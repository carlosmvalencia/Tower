import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { AdjustmentDirection, Environment, ExpectedReturn, ExpectedReturnStatus, Prisma, ReceiptStatus, ReturnReason, ReturnStatus } from '@prisma/client';
import { AuthenticatedUser } from '../auth/types';
import { daysLate, localDayRange } from '../common/local-time';
import { buildPaginatedResult } from '../common/pagination.dto';
import { PrismaService } from '../prisma/prisma.service';
import { StorageService } from '../storage/storage.service';
import { ChangeReturnStatusDto, CreateReturnDto, ListReturnsQueryDto, UpdateReturnDto } from './dto/return.dto';
import { transitionError } from './return-flow';

/** Autor de los registros que llegan de Sandor. La web lo usa para rotularlos. */
export const SANDOR = 'Sandor';

const listInclude = {
  customer: { select: { id: true, code: true, name: true } },
  site: { select: { id: true, name: true, city: true } },
  expected: { select: { occurredAt: true } },
  _count: { select: { photos: true } },
};

const detailInclude = {
  ...listInclude,
  events: { orderBy: { createdAt: 'asc' as const } },
  photos: { orderBy: { createdAt: 'asc' as const } },
};

// Campos corregibles y cómo se nombran en el historial.
const EDITABLE: Record<string, string> = {
  customerId: 'Cliente',
  siteId: 'Sede',
  type: 'Tipo',
  reason: 'Motivo',
  receivedAt: 'Fecha de ingreso',
  environment: 'Ambiente',
  product: 'Producto',
  lotCode: 'Lote',
  documentRef: 'Remisión / factura',
  boxes: 'Cajas',
  units: 'Unidades',
  productTempC: 'Temperatura del producto',
  vehicleTempC: 'Temperatura del vehículo',
  deliveredBy: 'Entrega',
  receivedBy: 'Recibe',
  vehiclePlate: 'Placa',
  notes: 'Notas',
};

type Fields = Pick<
  Prisma.ReturnRecordUncheckedCreateInput,
  | 'customerId' | 'siteId' | 'type' | 'reason' | 'environment' | 'product' | 'lotCode' | 'documentRef'
  | 'deliveredBy' | 'receivedBy' | 'vehiclePlate' | 'notes'
> & {
  receivedAt: Date;
  boxes: number;
  units: number;
  productTempC: number | null;
  vehicleTempC: number | null;
};

@Injectable()
export class ReturnsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
  ) {}

  async list(query: ListReturnsQueryDto) {
    const { page, pageSize, q, customerId, status, reason, from, to } = query;
    const where: Prisma.ReturnRecordWhereInput = {
      ...(customerId ? { customerId } : {}),
      ...(status ? { status } : {}),
      ...(reason ? { reason } : {}),
      ...(from || to
        ? {
            receivedAt: {
              ...(from ? { gte: localDayRange(from).from } : {}),
              ...(to ? { lt: localDayRange(to).to } : {}),
            },
          }
        : {}),
      ...(q
        ? {
            OR: ['code', 'product', 'lotCode', 'documentRef', 'deliveredBy', 'vehiclePlate']
              .map((field) => ({ [field]: { contains: q, mode: 'insensitive' } }) as Prisma.ReturnRecordWhereInput)
              .concat({ customer: { name: { contains: q, mode: 'insensitive' } } }),
          }
        : {}),
    };
    const [items, total] = await this.prisma.$transaction([
      this.prisma.returnRecord.findMany({
        where,
        skip: (page - 1) * pageSize,
        take: pageSize,
        orderBy: [{ receivedAt: 'desc' }, { code: 'desc' }],
        include: listInclude,
      }),
      this.prisma.returnRecord.count({ where }),
    ]);
    return buildPaginatedResult(items.map(withDaysLate), total, page, pageSize);
  }

  async findById(id: string) {
    const record = await this.prisma.returnRecord.findUnique({ where: { id }, include: detailInclude });
    if (!record) throw new NotFoundException('Devolución no encontrada');
    const photos = await Promise.all(
      record.photos.map(async (p) => ({ ...p, url: await this.storage.getReadUrl(p.key) })),
    );
    return { ...withDaysLate(record), photos };
  }

  async create(dto: CreateReturnDto, files: Express.Multer.File[], user: AuthenticatedUser) {
    assertImages(files);
    const fields = toFields(dto);
    await this.validate(fields);
    const byName = await this.userName(user);
    const expected = dto.expectedReturnId ? await this.pendingExpected(dto.expectedReturnId) : null;

    const keys: string[] = [];
    try {
      for (const f of files) {
        keys.push(await this.storage.save('returns', f.buffer, f.originalname, f.mimetype));
      }
      const entry = { toStatus: ReturnStatus.EN_BODEGA, note: 'Ingreso a bodega', byName, byId: user.id };
      const photos = keys.map((key) => ({ key, createdById: user.id as string | null }));
      const id = await this.createWithCode(
        {
          ...fields,
          createdById: user.id,
          photos: {
            create: expected?.photoKey ? [{ key: expected.photoKey, createdById: null }, ...photos] : photos,
          },
          events: { create: expected ? [sandorEvent(expected), entry] : entry },
        },
        expected && { record: expected, byName },
      );
      return await this.findById(id);
    } catch (e) {
      // Sin registro en la base, las fotos quedarían huérfanas en el bucket.
      const saved = keys.length > 0 && (await this.prisma.photo.count({ where: { key: { in: keys } } })) > 0;
      if (!saved) await Promise.all(keys.map((k) => this.storage.remove(k)));
      throw e;
    }
  }

  async update(id: string, dto: UpdateReturnDto, user: AuthenticatedUser) {
    const current = await this.prisma.returnRecord.findUnique({ where: { id } });
    if (!current) throw new NotFoundException('Devolución no encontrada');
    if (current.status !== ReturnStatus.EN_BODEGA) {
      throw new BadRequestException('Solo se pueden corregir los datos mientras la devolución está en bodega');
    }

    const before = toFields(current);
    const sent = Object.fromEntries(Object.entries(dto).filter(([, v]) => v !== undefined));
    const after = toFields({ ...current, ...sent });
    await this.validate(after);

    const changes = Object.keys(EDITABLE).filter((k) => show(before, k) !== show(after, k));
    if (changes.length === 0) return this.findById(id);

    const describe = (k: string) =>
      k === 'customerId' || k === 'siteId'
        ? EDITABLE[k]
        : `${EDITABLE[k]}: ${show(before, k) || '(vacío)'} → ${show(after, k) || '(vacío)'}`;
    const byName = await this.userName(user);

    await this.prisma.$transaction(async (tx) => {
      const { count } = await tx.returnRecord.updateMany({
        where: { id, status: ReturnStatus.EN_BODEGA },
        data: after,
      });
      if (before.customerId !== after.customerId) await relinkCustomer(tx, id, after.customerId);
      if (count === 0) throw new BadRequestException('La devolución cambió de estado — recarga la página');
      await tx.returnEvent.create({
        data: {
          returnId: id,
          fromStatus: current.status,
          toStatus: current.status,
          note: `Datos corregidos. ${changes.map(describe).join('; ')}`,
          byName,
          byId: user.id,
        },
      });
    });
    return this.findById(id);
  }

  async changeStatus(id: string, dto: ChangeReturnStatusDto, user: AuthenticatedUser) {
    const current = await this.prisma.returnRecord.findUnique({ where: { id } });
    if (!current) throw new NotFoundException('Devolución no encontrada');

    const error = transitionError(current.status, dto.status, user.role, dto);
    if (error) {
      throw error.forbidden ? new ForbiddenException(error.message) : new BadRequestException(error.message);
    }

    const typed = dto.reference?.trim() || null;
    // Los códigos EM/AJ se guardan en mayúsculas; los demás documentos, como los escribieron.
    const reference = dto.status === ReturnStatus.REINTEGRADA ? (typed?.toUpperCase() ?? null) : typed;
    if (dto.status === ReturnStatus.REINTEGRADA) {
      await this.assertStockEntry(reference!, current.customerId);
    }
    const byName = await this.userName(user);

    await this.prisma.$transaction(async (tx) => {
      // El filtro por estado evita que dos personas la cierren a la vez.
      const { count } = await tx.returnRecord.updateMany({
        where: { id, status: current.status },
        data: { status: dto.status },
      });
      if (count === 0) throw new BadRequestException('La devolución ya cambió de estado — recarga la página');
      await tx.returnEvent.create({
        data: {
          returnId: id,
          fromStatus: current.status,
          toStatus: dto.status,
          personName: dto.personName?.trim() || null,
          reference,
          note: dto.note?.trim() || null,
          byName,
          byId: user.id,
        },
      });
    });
    return this.findById(id);
  }

  async addPhotos(id: string, files: Express.Multer.File[], user: AuthenticatedUser) {
    assertImages(files);
    const exists = await this.prisma.returnRecord.count({ where: { id } });
    if (!exists) throw new NotFoundException('Devolución no encontrada');
    for (const f of files) {
      const key = await this.storage.save('returns', f.buffer, f.originalname, f.mimetype);
      await this.prisma.photo.create({ data: { key, returnId: id, createdById: user.id } });
    }
    return this.findById(id);
  }

  // ---------- Helpers ----------

  private async validate(f: Fields) {
    if (f.boxes + f.units <= 0) throw new BadRequestException('Registra cuántas cajas o unidades ingresan');
    if (f.environment !== Environment.DRY && f.productTempC == null) {
      throw new BadRequestException('La temperatura del producto es obligatoria en refrigerado y congelado');
    }
    if (f.reason === ReturnReason.OTRO && !f.notes) {
      throw new BadRequestException('Si el motivo es "Otro", explícalo en las notas');
    }
    if (f.receivedAt.getTime() > Date.now() + 10 * 60_000) {
      throw new BadRequestException('La fecha de ingreso no puede estar en el futuro');
    }
    if (!(await this.prisma.customer.count({ where: { id: f.customerId } }))) {
      throw new BadRequestException('El cliente no existe');
    }
    if (f.siteId && !(await this.prisma.customerSite.count({ where: { id: f.siteId, customerId: f.customerId } }))) {
      throw new BadRequestException('La sede no pertenece al cliente');
    }
  }

  /** El reintegro no suma inventario: exige el documento confirmado que sí lo sumó. */
  private async assertStockEntry(code: string, customerId: string) {
    const [receipts, adjustments] = await Promise.all([
      this.prisma.receipt.count({ where: { code, customerId, status: ReceiptStatus.CONFIRMED } }),
      this.prisma.adjustment.count({
        where: { code, direction: AdjustmentDirection.IN, product: { customerId } },
      }),
    ]);
    if (receipts + adjustments === 0) {
      throw new BadRequestException(
        `No hay una entrada (EM) confirmada ni un ajuste (AJ) de suma con el código ${code} para este cliente`,
      );
    }
  }

  private async pendingExpected(id: string): Promise<ExpectedReturn> {
    const expected = await this.prisma.expectedReturn.findUnique({ where: { id } });
    if (!expected) throw new NotFoundException('La devolución en camino no existe');
    if (expected.status !== ExpectedReturnStatus.PENDIENTE) throw new BadRequestException(ALREADY_CLOSED);
    return expected;
  }

  private async createWithCode(
    data: Omit<Prisma.ReturnRecordUncheckedCreateInput, 'code'>,
    expected: { record: ExpectedReturn; byName: string } | null,
  ): Promise<string> {
    for (let attempt = 1; ; attempt++) {
      const last = await this.prisma.returnRecord.findFirst({ orderBy: { code: 'desc' }, select: { code: true } });
      const next = last ? Number(last.code.slice(3)) + 1 : 1;
      try {
        return await this.prisma.$transaction(async (tx) => {
          const created = await tx.returnRecord.create({
            data: { ...data, code: `DV-${String(next).padStart(5, '0')}` },
            select: { id: true },
          });
          if (expected) {
            // El filtro por estado evita recibir dos veces la misma guía.
            const { count } = await tx.expectedReturn.updateMany({
              where: { id: expected.record.id, status: ExpectedReturnStatus.PENDIENTE },
              data: {
                status: ExpectedReturnStatus.RECIBIDA,
                returnId: created.id,
                customerId: data.customerId,
                closedAt: new Date(),
                closedBy: expected.byName,
              },
            });
            if (count === 0) throw new BadRequestException(ALREADY_CLOSED);
            // Solo se aprende el cliente la primera vez; después lo corrige un supervisor.
            await tx.sandorCustomerLink.upsert({
              where: { sandorCustomerId: expected.record.sandorCustomerId },
              create: { sandorCustomerId: expected.record.sandorCustomerId, customerId: data.customerId },
              update: {},
            });
          }
          return created.id;
        });
      } catch (e) {
        // Otra persona tomó el mismo consecutivo al tiempo.
        const taken = e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002';
        if (!taken || attempt >= 5) throw e;
      }
    }
  }

  private async userName(user: AuthenticatedUser): Promise<string> {
    const found = await this.prisma.user.findUnique({ where: { id: user.id }, select: { fullName: true } });
    return found?.fullName ?? user.email;
  }
}

const ALREADY_CLOSED = 'Esa devolución en camino ya fue recibida o cerrada — recarga la página';

/** Días que tardó en llegar una devolución reportada en Sandor (0: el mismo día). */
function withDaysLate<T extends { receivedAt: Date; expected?: { occurredAt: Date } | null }>(record: T) {
  const { expected, ...rest } = record;
  return { ...rest, daysLate: expected ? daysLate(expected.occurredAt, record.receivedAt) : 0 };
}

/** Si la DV vino de Sandor, corregir el cliente también corrige el vínculo. */
async function relinkCustomer(tx: Prisma.TransactionClient, returnId: string, customerId: string) {
  const expected = await tx.expectedReturn.findUnique({ where: { returnId } });
  if (!expected) return;
  await tx.expectedReturn.update({ where: { id: expected.id }, data: { customerId } });
  await tx.sandorCustomerLink.upsert({
    where: { sandorCustomerId: expected.sandorCustomerId },
    create: { sandorCustomerId: expected.sandorCustomerId, customerId },
    update: { customerId },
  });
}

/** Primer registro del historial: lo que pasó en la entrega, según Sandor. */
function sandorEvent(e: ExpectedReturn) {
  return {
    fromStatus: ReturnStatus.EN_BODEGA,
    toStatus: ReturnStatus.EN_BODEGA,
    reference: e.guide,
    note: [
      `${e.partial ? 'Entrega parcial' : 'Rechazada'} en ${e.pointName} (${e.customerName})`,
      `Motivo: ${e.reasonText}`,
      e.driverName && `Conductor: ${e.driverName}`,
      e.vehiclePlate && `Placa: ${e.vehiclePlate}`,
      `La guía llevaba ${e.guideUnits} unidades`,
    ]
      .filter(Boolean)
      .join('. '),
    byName: SANDOR,
    createdAt: e.occurredAt,
  };
}

function assertImages(files: Express.Multer.File[] | undefined) {
  if (!files?.length) throw new BadRequestException('Adjunta al menos una foto de la devolución');
  if (files.some((f) => !f.mimetype.startsWith('image/'))) {
    throw new BadRequestException('Solo se pueden adjuntar imágenes');
  }
}

type FieldSource = {
  [K in keyof CreateReturnDto]?: unknown;
} & Pick<CreateReturnDto, 'customerId' | 'type' | 'reason' | 'environment' | 'product' | 'deliveredBy' | 'receivedBy'> & {
    receivedAt: string | Date;
  };

/** Normaliza lo que viene del formulario o de la base a los mismos campos. */
function toFields(s: FieldSource): Fields {
  const text = (v: unknown) => (typeof v === 'string' && v.trim() ? v.trim() : null);
  const temp = (v: unknown) => (v == null || v === '' ? null : Number(v));
  return {
    customerId: s.customerId,
    siteId: text(s.siteId),
    type: s.type,
    reason: s.reason,
    receivedAt: new Date(s.receivedAt),
    environment: s.environment,
    product: s.product.trim(),
    lotCode: text(s.lotCode),
    documentRef: text(s.documentRef),
    boxes: Number(s.boxes ?? 0),
    units: Number(s.units ?? 0),
    productTempC: temp(s.productTempC),
    vehicleTempC: temp(s.vehicleTempC),
    deliveredBy: s.deliveredBy.trim(),
    receivedBy: s.receivedBy.trim(),
    vehiclePlate: text(s.vehiclePlate)?.toUpperCase() ?? null,
    notes: text(s.notes),
  };
}

function show(fields: Fields, key: string): string {
  const v = fields[key as keyof Fields];
  if (v instanceof Date) return v.toLocaleString('es-CO', { timeZone: 'America/Bogota', dateStyle: 'short', timeStyle: 'short' });
  return v == null ? '' : String(v);
}
