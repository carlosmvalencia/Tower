import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ExpectedReturn, ExpectedReturnStatus as S, Prisma } from '@prisma/client';
import { AuthenticatedUser } from '../auth/types';
import { daysLate, localDay, localDayRange } from '../common/local-time';
import { PrismaService } from '../prisma/prisma.service';
import { SANDOR } from '../returns/returns.service';
import { StorageService } from '../storage/storage.service';
import { LineState, SandorCancelDto, SandorReturnDto } from './dto/sandor-return.dto';
import { mapReason, matchCustomer, splitByEnvironment } from './matching';

const include = { customer: { select: { id: true, code: true, name: true } } };

@Injectable()
export class ExpectedReturnsService {
  private readonly recovering = new Map<string, Promise<string | null>>();

  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
    private readonly config: ConfigService,
  ) {}

  // ---------- Avisos de Sandor ----------

  /**
   * Crea o actualiza las devoluciones en camino de una guía. Sandor puede
   * repetir el mismo aviso (reintentos) sin que se dupliquen.
   */
  async report(dto: SandorReturnDto): Promise<{ count: number }> {
    const version = new Date(dto.version);
    const existing = await this.prisma.expectedReturn.findMany({ where: { sandorLineId: dto.lineId } });
    if (isStale(existing, version)) return { count: 0 };

    const photoKey = await this.copyPhoto(dto.photoKey, existing);
    const customerId = await this.resolveCustomer(dto.customer);
    const parts = splitByEnvironment(dto.units);
    const ref = (p: (typeof parts)[number]) => `${dto.lineId}:${p.environment ?? '-'}`;

    await this.prisma.$transaction(async (tx) => {
      for (const part of parts) {
        const data = {
          lineState: dto.state,
          lineVersion: version,
          guide: dto.guide,
          partial: dto.state === 'PARTIAL',
          customerId,
          sandorCustomerId: dto.customer.id,
          customerName: dto.customer.name,
          pointName: dto.pointName,
          environment: part.environment,
          guideUnits: part.units,
          reason: mapReason(dto.reason),
          reasonText: dto.reasonText?.trim() || 'Sin motivo registrado',
          vehiclePlate: dto.vehiclePlate ?? null,
          driverName: dto.driverName ?? null,
          occurredAt: new Date(dto.occurredAt),
          sourcePhotoKey: dto.photoKey ?? null,
          photoKey,
        };
        const current = existing.find((e) => e.ref === ref(part));
        if (!current) {
          await tx.expectedReturn.create({ data: { ...data, ref: ref(part), sandorLineId: dto.lineId } });
        } else if (current.status === S.PENDIENTE || current.status === S.CANCELADA) {
          // El filtro por estado respeta una recepción hecha en este instante.
          await tx.expectedReturn.updateMany({
            where: { id: current.id, status: current.status },
            data: { ...data, status: S.PENDIENTE, closedAt: null, closedBy: null, closeNote: null },
          });
        } else {
          await this.noteLateChange(tx, current, dto.state, version, 'la guía volvió a quedar rechazada o parcial');
        }
      }
      // Ambientes que la guía ya no tiene (corrigieron las cantidades en Sandor).
      for (const gone of existing.filter((e) => !parts.some((p) => ref(p) === e.ref))) {
        await this.cancelOne(tx, gone, version, 'la guía ya no lleva unidades en este ambiente');
      }
    });
    return { count: parts.length };
  }

  /** La guía dejó de estar rechazada o parcial, o la borraron en Sandor. */
  async cancel(dto: SandorCancelDto): Promise<{ count: number }> {
    const version = new Date(dto.version);
    const existing = await this.prisma.expectedReturn.findMany({ where: { sandorLineId: dto.lineId } });
    if (isStale(existing, version)) return { count: 0 };
    await this.prisma.$transaction(async (tx) => {
      for (const e of existing) await this.cancelOne(tx, e, version, dto.detail);
    });
    return { count: existing.length };
  }

  private async cancelOne(tx: Prisma.TransactionClient, e: ExpectedReturn, version: Date, detail: string) {
    if (e.status === S.PENDIENTE) {
      await tx.expectedReturn.updateMany({
        where: { id: e.id, status: S.PENDIENTE },
        data: {
          status: S.CANCELADA,
          lineState: 'CANCELLED',
          lineVersion: version,
          closedAt: new Date(),
          closedBy: SANDOR,
          closeNote: detail,
        },
      });
    } else {
      await this.noteLateChange(tx, e, 'CANCELLED', version, detail);
    }
  }

  /** Si bodega ya la recibió no se toca la DV: solo queda el aviso en su historial. */
  private async noteLateChange(
    tx: Prisma.TransactionClient,
    e: ExpectedReturn,
    state: LineState,
    version: Date,
    detail: string,
  ) {
    const changed = (e.lineState === 'CANCELLED') !== (state === 'CANCELLED');
    await tx.expectedReturn.update({ where: { id: e.id }, data: { lineState: state, lineVersion: version } });
    if (!changed || !e.returnId) return;
    const record = await tx.returnRecord.findUnique({ where: { id: e.returnId }, select: { status: true } });
    await tx.returnEvent.create({
      data: {
        returnId: e.returnId,
        fromStatus: record!.status,
        toStatus: record!.status,
        reference: e.guide,
        note: `Cambio en Sandor después de recibirla: ${detail}`,
        byName: SANDOR,
      },
    });
  }

  private async resolveCustomer(sandor: SandorReturnDto['customer']): Promise<string | null> {
    const link = await this.prisma.sandorCustomerLink.findUnique({ where: { sandorCustomerId: sandor.id } });
    if (link) return link.customerId;
    const candidates = await this.prisma.customer.findMany({
      where: { isActive: true },
      select: { id: true, name: true, taxId: true },
    });
    return matchCustomer(sandor, candidates);
  }

  /** Copia propia: Sandor borra la foto si el conductor la vuelve a tomar. */
  private async copyPhoto(source: string | null | undefined, existing: ExpectedReturn[]): Promise<string | null> {
    const bucket = this.config.get<string>('SANDOR_BUCKET');
    if (!source || !bucket) return null;
    const copied = existing.find((e) => e.sourcePhotoKey === source && e.photoKey);
    return copied?.photoKey ?? (await this.storage.copyFrom(bucket, source, 'returns'));
  }

  /**
   * Copia la foto del conductor si no se pudo cuando llegó el aviso (por
   * ejemplo, si el almacenamiento de Tower no estaba disponible).
   */
  private recoverPhoto(e: ExpectedReturn): Promise<string | null> {
    // Las de una misma guía se piden juntas: una sola copia para todas.
    const source = e.sourcePhotoKey ?? '';
    let pending = this.recovering.get(source);
    if (!pending) {
      pending = this.copyMissingPhoto(e).finally(() => this.recovering.delete(source));
      this.recovering.set(source, pending);
    }
    return pending;
  }

  private async copyMissingPhoto(e: ExpectedReturn): Promise<string | null> {
    const bucket = this.config.get<string>('SANDOR_BUCKET');
    if (!e.sourcePhotoKey || !bucket) return null;
    try {
      const key = await this.storage.copyFrom(bucket, e.sourcePhotoKey, 'returns');
      if (!key) return null;
      // Las de la misma guía comparten la foto.
      await this.prisma.expectedReturn.updateMany({
        where: { sourcePhotoKey: e.sourcePhotoKey, photoKey: null },
        data: { photoKey: key },
      });
      return key;
    } catch {
      return null;
    }
  }

  // ---------- Bodega ----------

  async listPending() {
    const items = await this.prisma.expectedReturn.findMany({
      where: { status: S.PENDIENTE },
      orderBy: { occurredAt: 'asc' },
      include,
    });
    return Promise.all(items.map((e) => this.present(e)));
  }

  /** Cuántas están en mora: se reportaron antes de hoy y no han llegado. */
  async countLate(): Promise<{ count: number }> {
    const today = localDayRange(localDay(new Date())).from;
    return { count: await this.prisma.expectedReturn.count({ where: { status: S.PENDIENTE, occurredAt: { lt: today } } }) };
  }

  async findById(id: string) {
    const e = await this.prisma.expectedReturn.findUnique({ where: { id }, include });
    if (!e) throw new NotFoundException('La devolución en camino no existe');
    return this.present(e);
  }

  async discard(id: string, note: string, user: AuthenticatedUser) {
    const author = await this.prisma.user.findUnique({ where: { id: user.id }, select: { fullName: true } });
    const { count } = await this.prisma.expectedReturn.updateMany({
      where: { id, status: S.PENDIENTE },
      data: {
        status: S.DESCARTADA,
        closedAt: new Date(),
        closedBy: author?.fullName ?? user.email,
        closeNote: note.trim(),
      },
    });
    if (count === 0) throw new BadRequestException('Esa devolución ya fue recibida o cerrada — recarga la página');
    return this.findById(id);
  }

  private async present<T extends ExpectedReturn>(e: T) {
    const { sourcePhotoKey, lineVersion, ...rest } = e;
    const photoKey = e.photoKey ?? (e.status === S.PENDIENTE ? await this.recoverPhoto(e) : null);
    return {
      ...rest,
      daysLate: e.status === S.PENDIENTE ? daysLate(e.occurredAt, new Date()) : 0,
      photoUrl: photoKey ? await this.storage.getReadUrl(photoKey) : null,
    };
  }
}

/** Un aviso más viejo que el último aplicado llegó tarde: se ignora. */
function isStale(existing: ExpectedReturn[], version: Date): boolean {
  return existing.some((e) => e.lineVersion > version);
}
