import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { MaintenanceStatus, MaintenanceType, Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { StorageService } from '../storage/storage.service';
import { buildPaginatedResult, Paginated } from '../common/pagination.dto';
import {
  AddPartDto,
  CompleteMaintenanceDto,
  CreateAssetDto,
  CreateMaintenanceDto,
  ListAssetsQueryDto,
  ListMaintenancesQueryDto,
  UpdateAssetDto,
  UpdateMaintenanceDto,
} from './dto/maintenance.dto';

const assetSelect = {
  select: { id: true, code: true, name: true, category: true, location: true, horometer: true },
};

const maintenanceInclude = {
  asset: assetSelect,
  parts: { orderBy: { createdAt: 'asc' as const } },
  photos: { orderBy: { createdAt: 'asc' as const } },
};

@Injectable()
export class MaintenanceService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
  ) {}

  // ================= Equipos =================

  async listAssets(query: ListAssetsQueryDto): Promise<Paginated<unknown>> {
    const { page, pageSize, q, category } = query;
    const where: Prisma.AssetWhereInput = {
      ...(category ? { category } : {}),
      ...(q
        ? {
            OR: [
              { code: { contains: q, mode: 'insensitive' } },
              { name: { contains: q, mode: 'insensitive' } },
              { brand: { contains: q, mode: 'insensitive' } },
              { serial: { contains: q, mode: 'insensitive' } },
              { location: { contains: q, mode: 'insensitive' } },
            ],
          }
        : {}),
    };

    const [items, total] = await this.prisma.$transaction([
      this.prisma.asset.findMany({
        where,
        skip: (page - 1) * pageSize,
        take: pageSize,
        orderBy: [{ category: 'asc' }, { name: 'asc' }],
        include: {
          _count: { select: { maintenances: true } },
          maintenances: {
            where: { status: MaintenanceStatus.SCHEDULED },
            orderBy: { scheduledDate: 'asc' },
            take: 1,
            select: { id: true, code: true, scheduledDate: true, type: true },
          },
        },
      }),
      this.prisma.asset.count({ where }),
    ]);

    const withNext = items.map((a) => ({
      ...a,
      nextMaintenance: a.maintenances[0] ?? null,
      maintenances: undefined,
    }));
    return buildPaginatedResult(withNext, total, page, pageSize);
  }

  async assetOptions() {
    return this.prisma.asset.findMany({
      where: { isActive: true },
      select: { id: true, code: true, name: true, category: true, horometer: true },
      orderBy: { name: 'asc' },
    });
  }

  async findAssetById(id: string) {
    const asset = await this.prisma.asset.findUnique({
      where: { id },
      include: {
        maintenances: {
          orderBy: { createdAt: 'desc' },
          include: { parts: true },
        },
      },
    });
    if (!asset) throw new NotFoundException('Equipo no encontrado');

    const totalSpent = asset.maintenances
      .filter((m) => m.status === MaintenanceStatus.COMPLETED)
      .reduce((sum, m) => sum + this.maintenanceCost(m), 0);

    return {
      ...asset,
      totalSpent: round2(totalSpent),
      maintenances: asset.maintenances.map((m) => ({ ...m, totalCost: this.maintenanceCost(m) })),
    };
  }

  async createAsset(dto: CreateAssetDto) {
    const code = await this.nextCode('asset', 'EQ-', 4);
    return this.prisma.asset.create({ data: { ...dto, code } });
  }

  async updateAsset(id: string, dto: UpdateAssetDto) {
    const existing = await this.prisma.asset.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Equipo no encontrado');
    return this.prisma.asset.update({ where: { id }, data: dto });
  }

  // ================= Mantenimientos =================

  async listMaintenances(query: ListMaintenancesQueryDto): Promise<Paginated<unknown>> {
    const { page, pageSize, q, assetId, status, type } = query;
    const where: Prisma.MaintenanceWhereInput = {
      ...(assetId ? { assetId } : {}),
      ...(status ? { status } : {}),
      ...(type ? { type } : {}),
      ...(q
        ? {
            OR: [
              { code: { contains: q, mode: 'insensitive' } },
              { description: { contains: q, mode: 'insensitive' } },
              { providerName: { contains: q, mode: 'insensitive' } },
              { asset: { name: { contains: q, mode: 'insensitive' } } },
            ],
          }
        : {}),
    };

    const [items, total] = await this.prisma.$transaction([
      this.prisma.maintenance.findMany({
        where,
        skip: (page - 1) * pageSize,
        take: pageSize,
        orderBy: [{ status: 'asc' }, { scheduledDate: 'asc' }, { createdAt: 'desc' }],
        include: { asset: assetSelect, parts: true, _count: { select: { photos: true } } },
      }),
      this.prisma.maintenance.count({ where }),
    ]);

    return buildPaginatedResult(
      items.map((m) => ({ ...m, totalCost: this.maintenanceCost(m) })),
      total,
      page,
      pageSize,
    );
  }

  /** Alertas: programados vencidos y próximos (15 días). */
  async alerts() {
    const now = startOfTodayUtc();
    const soon = new Date(now.getTime() + 15 * 86_400_000);
    const scheduled = await this.prisma.maintenance.findMany({
      where: {
        status: { in: [MaintenanceStatus.SCHEDULED, MaintenanceStatus.IN_PROGRESS] },
        scheduledDate: { lte: soon },
      },
      orderBy: { scheduledDate: 'asc' },
      include: { asset: assetSelect },
    });
    return {
      overdue: scheduled.filter((m) => m.scheduledDate && m.scheduledDate < now),
      upcoming: scheduled.filter((m) => !m.scheduledDate || m.scheduledDate >= now),
    };
  }

  async findMaintenanceById(id: string) {
    const maintenance = await this.prisma.maintenance.findUnique({
      where: { id },
      include: maintenanceInclude,
    });
    if (!maintenance) throw new NotFoundException('Mantenimiento no encontrado');
    return this.withExtras(maintenance);
  }

  async createMaintenance(dto: CreateMaintenanceDto, userId?: string) {
    const asset = await this.prisma.asset.findUnique({ where: { id: dto.assetId } });
    if (!asset) throw new NotFoundException('Equipo no encontrado');
    const code = await this.nextCode('maintenance', 'MT-', 4);
    const created = await this.prisma.maintenance.create({
      data: {
        code,
        assetId: dto.assetId,
        type: dto.type,
        scheduledDate: dto.scheduledDate ? new Date(dto.scheduledDate) : undefined,
        description: dto.description.trim(),
        providerName: dto.providerName?.trim(),
        notes: dto.notes,
        createdById: userId,
      },
    });
    return this.findMaintenanceById(created.id);
  }

  async updateMaintenance(id: string, dto: UpdateMaintenanceDto) {
    await this.ensureOpen(id);
    await this.prisma.maintenance.update({
      where: { id },
      data: {
        type: dto.type,
        status: dto.status === MaintenanceStatus.IN_PROGRESS || dto.status === MaintenanceStatus.SCHEDULED ? dto.status : undefined,
        scheduledDate: dto.scheduledDate ? new Date(dto.scheduledDate) : undefined,
        description: dto.description?.trim(),
        providerName: dto.providerName?.trim(),
        laborCost: dto.laborCost,
        notes: dto.notes,
      },
    });
    return this.findMaintenanceById(id);
  }

  /**
   * Completar: fija fecha/horómetro/costos y, si se definió el próximo
   * servicio, crea automáticamente el siguiente mantenimiento programado
   * y actualiza el horómetro del equipo.
   */
  async complete(id: string, dto: CompleteMaintenanceDto, userId?: string) {
    const maintenance = await this.ensureOpen(id);

    await this.prisma.$transaction(async (tx) => {
      await tx.maintenance.update({
        where: { id },
        data: {
          status: MaintenanceStatus.COMPLETED,
          completedDate: dto.completedDate ? new Date(dto.completedDate) : new Date(),
          atHours: dto.atHours,
          laborCost: dto.laborCost,
          nextServiceDate: dto.nextServiceDate ? new Date(dto.nextServiceDate) : undefined,
          nextServiceHours: dto.nextServiceHours,
          notes: dto.notes ?? undefined,
        },
      });

      if (dto.atHours != null) {
        await tx.asset.update({ where: { id: maintenance.assetId }, data: { horometer: dto.atHours } });
      }

      if (dto.nextServiceDate) {
        const code = await this.nextCode('maintenance', 'MT-', 4, tx);
        await tx.maintenance.create({
          data: {
            code,
            assetId: maintenance.assetId,
            type: MaintenanceType.PREVENTIVE,
            scheduledDate: new Date(dto.nextServiceDate),
            description: `Preventivo programado (seguimiento de ${maintenance.code})`,
            providerName: maintenance.providerName,
            createdById: userId,
          },
        });
      }
    });

    return this.findMaintenanceById(id);
  }

  async cancel(id: string) {
    await this.ensureOpen(id);
    await this.prisma.maintenance.update({
      where: { id },
      data: { status: MaintenanceStatus.CANCELLED },
    });
    return this.findMaintenanceById(id);
  }

  // ---------- Repuestos ----------

  async addPart(maintenanceId: string, dto: AddPartDto) {
    await this.ensureOpen(maintenanceId);
    await this.prisma.maintenancePart.create({
      data: { maintenanceId, name: dto.name.trim(), quantity: dto.quantity, unitPrice: dto.unitPrice },
    });
    return this.findMaintenanceById(maintenanceId);
  }

  async removePart(maintenanceId: string, partId: string) {
    await this.ensureOpen(maintenanceId);
    const part = await this.prisma.maintenancePart.findFirst({ where: { id: partId, maintenanceId } });
    if (!part) throw new NotFoundException('Repuesto no encontrado');
    await this.prisma.maintenancePart.delete({ where: { id: partId } });
    return this.findMaintenanceById(maintenanceId);
  }

  // ---------- Fotos ----------

  async addPhoto(maintenanceId: string, file: Express.Multer.File, userId?: string) {
    const maintenance = await this.prisma.maintenance.findUnique({ where: { id: maintenanceId } });
    if (!maintenance) throw new NotFoundException('Mantenimiento no encontrado');
    const key = await this.storage.save('maintenance', file.buffer, file.originalname, file.mimetype);
    const photo = await this.prisma.photo.create({
      data: { key, maintenanceId, createdById: userId },
    });
    return { ...photo, url: await this.storage.getReadUrl(key) };
  }

  async removePhoto(maintenanceId: string, photoId: string) {
    const photo = await this.prisma.photo.findFirst({ where: { id: photoId, maintenanceId } });
    if (!photo) throw new NotFoundException('Foto no encontrada');
    await this.prisma.photo.delete({ where: { id: photoId } });
    await this.storage.remove(photo.key);
    return { ok: true };
  }

  // ---------- Helpers ----------

  private async ensureOpen(id: string) {
    const maintenance = await this.prisma.maintenance.findUnique({ where: { id } });
    if (!maintenance) throw new NotFoundException('Mantenimiento no encontrado');
    if (
      maintenance.status === MaintenanceStatus.COMPLETED ||
      maintenance.status === MaintenanceStatus.CANCELLED
    ) {
      throw new BadRequestException('El mantenimiento ya está completado o anulado');
    }
    return maintenance;
  }

  private maintenanceCost(m: { laborCost: Prisma.Decimal; parts: { quantity: Prisma.Decimal; unitPrice: Prisma.Decimal }[] }): number {
    const parts = m.parts.reduce((s, p) => s + Number(p.quantity) * Number(p.unitPrice), 0);
    return round2(Number(m.laborCost) + parts);
  }

  private async withExtras<T extends { photos: { key: string }[]; laborCost: Prisma.Decimal; parts: { quantity: Prisma.Decimal; unitPrice: Prisma.Decimal }[] }>(m: T) {
    const photos = await Promise.all(
      m.photos.map(async (p) => ({ ...p, url: await this.storage.getReadUrl(p.key) })),
    );
    return { ...m, photos, totalCost: this.maintenanceCost(m) };
  }

  private async nextCode(
    model: 'asset' | 'maintenance',
    prefix: string,
    pad: number,
    tx?: Prisma.TransactionClient,
  ): Promise<string> {
    const client = tx ?? this.prisma;
    const delegate = model === 'asset' ? client.asset : client.maintenance;
    const last = await (delegate as typeof client.asset).findFirst({
      where: { code: { startsWith: prefix } },
      orderBy: { code: 'desc' },
      select: { code: true },
    });
    const lastNum = last ? parseInt(last.code.slice(prefix.length), 10) : 0;
    const next = Number.isNaN(lastNum) ? 1 : lastNum + 1;
    return `${prefix}${String(next).padStart(pad, '0')}`;
  }
}

function startOfTodayUtc(): Date {
  const now = new Date();
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}
