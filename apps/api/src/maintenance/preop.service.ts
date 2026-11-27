import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { CheckItemResult, CheckStatus, MaintenanceType, Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { StorageService } from '../storage/storage.service';
import { buildPaginatedResult, Paginated } from '../common/pagination.dto';
import { AuthenticatedUser } from '../auth/types';
import { PREOP_TEMPLATE } from './preop-template';
import { CreateCheckDto, ListChecksQueryDto } from './dto/preop.dto';

const assetSelect = {
  select: { id: true, code: true, name: true, category: true, location: true, horometer: true },
};

@Injectable()
export class PreOpService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
  ) {}

  template() {
    return PREOP_TEMPLATE;
  }

  async list(query: ListChecksQueryDto): Promise<Paginated<unknown>> {
    const { page, pageSize, q, assetId, status } = query;
    const where: Prisma.PreOpCheckWhereInput = {
      ...(assetId ? { assetId } : {}),
      ...(status ? { status } : {}),
      ...(q
        ? {
            OR: [
              { code: { contains: q, mode: 'insensitive' } },
              { operatorName: { contains: q, mode: 'insensitive' } },
              { asset: { name: { contains: q, mode: 'insensitive' } } },
            ],
          }
        : {}),
    };

    const [items, total] = await this.prisma.$transaction([
      this.prisma.preOpCheck.findMany({
        where,
        skip: (page - 1) * pageSize,
        take: pageSize,
        orderBy: { checkedAt: 'desc' },
        include: {
          asset: assetSelect,
          items: { where: { result: CheckItemResult.FAIL }, select: { label: true } },
        },
      }),
      this.prisma.preOpCheck.count({ where }),
    ]);

    return buildPaginatedResult(
      items.map((c) => ({ ...c, failCount: c.items.length, items: undefined })),
      total,
      page,
      pageSize,
    );
  }

  async findById(id: string) {
    const check = await this.prisma.preOpCheck.findUnique({
      where: { id },
      include: {
        asset: assetSelect,
        items: { orderBy: { order: 'asc' } },
        photos: { orderBy: { createdAt: 'asc' } },
      },
    });
    if (!check) throw new NotFoundException('Chequeo no encontrado');
    const photos = await Promise.all(
      check.photos.map(async (p) => ({ ...p, url: await this.storage.getReadUrl(p.key) })),
    );
    return { ...check, photos };
  }

  async create(dto: CreateCheckDto, user: AuthenticatedUser & { fullName?: string }) {
    const asset = await this.prisma.asset.findUnique({ where: { id: dto.assetId } });
    if (!asset) throw new NotFoundException('Equipo no encontrado');

    // Cada ítem de la plantilla debe venir respondido
    const byKey = new Map(dto.items.map((i) => [i.key, i]));
    const missing = PREOP_TEMPLATE.filter((t) => !byKey.has(t.key));
    if (missing.length > 0) {
      throw new BadRequestException(
        `Faltan ítems por responder: ${missing.map((m) => m.label).join('; ')}`,
      );
    }
    for (const item of dto.items) {
      if (item.result === CheckItemResult.FAIL && !item.observation?.trim()) {
        const label = PREOP_TEMPLATE.find((t) => t.key === item.key)?.label ?? item.key;
        throw new BadRequestException(`El ítem "${label}" está en MAL — describe la falla`);
      }
    }

    const hasFail = dto.items.some((i) => i.result === CheckItemResult.FAIL);
    const status = hasFail ? CheckStatus.NO_APTO : CheckStatus.APTO;

    const operator = await this.prisma.user.findUnique({ where: { id: user.id } });
    const code = await this.nextCode();

    const created = await this.prisma.$transaction(async (tx) => {
      const check = await tx.preOpCheck.create({
        data: {
          code,
          assetId: dto.assetId,
          status,
          horometer: dto.horometer,
          batteryPct: dto.batteryPct,
          errorCodes: dto.errorCodes?.trim() || null,
          notes: dto.notes?.trim() || null,
          operatorName: operator?.fullName ?? user.email,
          createdById: user.id,
          items: {
            create: PREOP_TEMPLATE.map((t, order) => {
              const answer = byKey.get(t.key)!;
              return {
                key: t.key,
                group: t.group,
                label: t.label,
                result: answer.result,
                observation: answer.observation?.trim() || null,
                order,
              };
            }),
          },
        },
      });

      if (dto.horometer != null) {
        await tx.asset.update({ where: { id: dto.assetId }, data: { horometer: dto.horometer } });
      }
      return check;
    });

    return this.findById(created.id);
  }

  /** Crea un mantenimiento correctivo a partir de un chequeo NO APTO. */
  async createCorrective(id: string, user: AuthenticatedUser) {
    const check = await this.prisma.preOpCheck.findUnique({
      where: { id },
      include: { items: { where: { result: CheckItemResult.FAIL }, orderBy: { order: 'asc' } } },
    });
    if (!check) throw new NotFoundException('Chequeo no encontrado');
    if (check.status !== CheckStatus.NO_APTO) {
      throw new BadRequestException('El chequeo no tiene fallas — no requiere correctivo');
    }
    if (check.maintenanceId) {
      throw new BadRequestException('Este chequeo ya tiene un correctivo creado');
    }

    const fails = check.items
      .map((i) => `• ${i.label}${i.observation ? ` — ${i.observation}` : ''}`)
      .join('\n');
    const description = `Fallas del chequeo preoperativo ${check.code}:\n${fails}${
      check.errorCodes ? `\nCódigos de error: ${check.errorCodes}` : ''
    }`;

    const codeNum = await this.nextMaintenanceCode();
    const maintenance = await this.prisma.$transaction(async (tx) => {
      const m = await tx.maintenance.create({
        data: {
          code: codeNum,
          assetId: check.assetId,
          type: MaintenanceType.CORRECTIVE,
          scheduledDate: new Date(),
          description,
          createdById: user.id,
        },
      });
      await tx.preOpCheck.update({ where: { id }, data: { maintenanceId: m.id } });
      return m;
    });

    return { maintenanceId: maintenance.id, code: maintenance.code };
  }

  async addPhoto(checkId: string, file: Express.Multer.File, userId?: string) {
    const check = await this.prisma.preOpCheck.findUnique({ where: { id: checkId } });
    if (!check) throw new NotFoundException('Chequeo no encontrado');
    const key = await this.storage.save('preop', file.buffer, file.originalname, file.mimetype);
    const photo = await this.prisma.photo.create({
      data: { key, preOpCheckId: checkId, createdById: userId },
    });
    return { ...photo, url: await this.storage.getReadUrl(key) };
  }

  private async nextCode(): Promise<string> {
    const last = await this.prisma.preOpCheck.findFirst({
      where: { code: { startsWith: 'CH-' } },
      orderBy: { code: 'desc' },
      select: { code: true },
    });
    const lastNum = last ? parseInt(last.code.slice(3), 10) : 0;
    return `CH-${String((Number.isNaN(lastNum) ? 0 : lastNum) + 1).padStart(4, '0')}`;
  }

  private async nextMaintenanceCode(): Promise<string> {
    const last = await this.prisma.maintenance.findFirst({
      where: { code: { startsWith: 'MT-' } },
      orderBy: { code: 'desc' },
      select: { code: true },
    });
    const lastNum = last ? parseInt(last.code.slice(3), 10) : 0;
    return `MT-${String((Number.isNaN(lastNum) ? 0 : lastNum) + 1).padStart(4, '0')}`;
  }
}
