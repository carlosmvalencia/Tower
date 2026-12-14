import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { AppointmentStatus, Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { SettingsService } from '../settings/settings.service';
import { buildPaginatedResult, Paginated } from '../common/pagination.dto';
import {
  CreateAppointmentDto,
  ListAppointmentsQueryDto,
  UpdateAppointmentDto,
  UpdateDockDto,
} from './dto/appointment.dto';

// Colombia es UTC-5 todo el año (sin horario de verano).
const TZ_OFFSET_HOURS = 5;

const customerSelect = { select: { id: true, code: true, name: true } };
const ACTIVE_STATUSES: AppointmentStatus[] = [
  AppointmentStatus.PROGRAMADA,
  AppointmentStatus.EN_MUELLE,
];

const appointmentInclude = {
  dock: true,
  customer: customerSelect,
};

@Injectable()
export class AppointmentsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly settings: SettingsService,
  ) {}

  // ================= Muelles =================

  async listDocks() {
    return this.prisma.dock.findMany({ orderBy: { number: 'asc' } });
  }

  async updateDock(id: string, dto: UpdateDockDto) {
    const dock = await this.prisma.dock.findUnique({ where: { id } });
    if (!dock) throw new NotFoundException('Muelle no encontrado');
    return this.prisma.dock.update({
      where: { id },
      data: {
        isEnabled: dto.isEnabled,
        restriction: dto.restriction?.trim() || (dto.restriction === '' ? null : undefined),
        notes: dto.notes,
      },
    });
  }

  // ================= Citas =================

  /** Agenda de un día: todos los muelles con sus citas. */
  async dayAgenda(dateStr: string) {
    const { from, to } = localDayRange(dateStr);
    const [docks, appointments, settings] = await Promise.all([
      this.listDocks(),
      this.prisma.dockAppointment.findMany({
        where: { startAt: { gte: from, lt: to } },
        orderBy: { startAt: 'asc' },
        include: appointmentInclude,
      }),
      this.settings.getAll(),
    ]);
    return {
      date: dateStr,
      startHour: Number(settings['dock.startHour']),
      endHour: Number(settings['dock.endHour']),
      docks,
      appointments,
    };
  }

  async list(query: ListAppointmentsQueryDto): Promise<Paginated<unknown>> {
    const { page, pageSize, q, status, dockId, date } = query;
    const range = date ? localDayRange(date) : null;
    const where: Prisma.DockAppointmentWhereInput = {
      ...(status ? { status } : {}),
      ...(dockId ? { dockId } : {}),
      ...(range ? { startAt: { gte: range.from, lt: range.to } } : {}),
      ...(q
        ? {
            OR: [
              { code: { contains: q, mode: 'insensitive' } },
              { partyName: { contains: q, mode: 'insensitive' } },
              { vehiclePlate: { contains: q, mode: 'insensitive' } },
              { customer: { name: { contains: q, mode: 'insensitive' } } },
            ],
          }
        : {}),
    };

    const [items, total] = await this.prisma.$transaction([
      this.prisma.dockAppointment.findMany({
        where,
        skip: (page - 1) * pageSize,
        take: pageSize,
        orderBy: { startAt: 'desc' },
        include: appointmentInclude,
      }),
      this.prisma.dockAppointment.count({ where }),
    ]);
    return buildPaginatedResult(items, total, page, pageSize);
  }

  async findById(id: string) {
    const appointment = await this.prisma.dockAppointment.findUnique({
      where: { id },
      include: appointmentInclude,
    });
    if (!appointment) throw new NotFoundException('Cita no encontrada');
    return appointment;
  }

  async create(dto: CreateAppointmentDto, userId?: string) {
    const startAt = new Date(dto.startAt);
    const endAt = new Date(dto.endAt);
    await this.validateSlot(dto.dockId, startAt, endAt);

    const code = await this.nextCode();
    const created = await this.prisma.dockAppointment.create({
      data: {
        code,
        dockId: dto.dockId,
        purpose: dto.purpose,
        startAt,
        endAt,
        partyName: dto.partyName.trim(),
        customerId: dto.customerId || undefined,
        vehiclePlate: dto.vehiclePlate?.trim().toUpperCase() || undefined,
        driverName: dto.driverName?.trim() || undefined,
        contactPhone: dto.contactPhone?.trim() || undefined,
        expected: dto.expected?.trim() || undefined,
        notes: dto.notes?.trim() || undefined,
        createdById: userId,
      },
      include: appointmentInclude,
    });
    return created;
  }

  async update(id: string, dto: UpdateAppointmentDto) {
    const existing = await this.findById(id);
    if (!ACTIVE_STATUSES.includes(existing.status)) {
      throw new BadRequestException('La cita ya está cerrada (completada, cancelada o no show)');
    }

    const dockId = dto.dockId ?? existing.dockId;
    const startAt = dto.startAt ? new Date(dto.startAt) : existing.startAt;
    const endAt = dto.endAt ? new Date(dto.endAt) : existing.endAt;
    if (dto.dockId || dto.startAt || dto.endAt) {
      await this.validateSlot(dockId, startAt, endAt, id);
    }

    await this.prisma.dockAppointment.update({
      where: { id },
      data: {
        dockId: dto.dockId,
        purpose: dto.purpose,
        startAt: dto.startAt ? startAt : undefined,
        endAt: dto.endAt ? endAt : undefined,
        partyName: dto.partyName?.trim(),
        customerId: dto.customerId === '' ? null : dto.customerId,
        vehiclePlate: dto.vehiclePlate?.trim().toUpperCase(),
        driverName: dto.driverName?.trim(),
        contactPhone: dto.contactPhone?.trim(),
        expected: dto.expected?.trim(),
        notes: dto.notes?.trim(),
      },
    });
    return this.findById(id);
  }

  // ---------- Transiciones de estado ----------

  async markArrived(id: string) {
    const appointment = await this.findById(id);
    if (appointment.status !== AppointmentStatus.PROGRAMADA) {
      throw new BadRequestException('Solo una cita programada puede marcarse como llegada');
    }
    await this.prisma.dockAppointment.update({
      where: { id },
      data: { status: AppointmentStatus.EN_MUELLE, arrivedAt: new Date() },
    });
    return this.findById(id);
  }

  async complete(id: string) {
    const appointment = await this.findById(id);
    if (!ACTIVE_STATUSES.includes(appointment.status)) {
      throw new BadRequestException('La cita ya está cerrada');
    }
    await this.prisma.dockAppointment.update({
      where: { id },
      data: {
        status: AppointmentStatus.COMPLETADA,
        arrivedAt: appointment.arrivedAt ?? new Date(),
        departedAt: new Date(),
      },
    });
    return this.findById(id);
  }

  async markNoShow(id: string) {
    const appointment = await this.findById(id);
    if (appointment.status !== AppointmentStatus.PROGRAMADA) {
      throw new BadRequestException('Solo una cita programada puede marcarse como no show');
    }
    await this.prisma.dockAppointment.update({
      where: { id },
      data: { status: AppointmentStatus.NO_SHOW },
    });
    return this.findById(id);
  }

  async cancel(id: string) {
    const appointment = await this.findById(id);
    if (!ACTIVE_STATUSES.includes(appointment.status)) {
      throw new BadRequestException('La cita ya está cerrada');
    }
    await this.prisma.dockAppointment.update({
      where: { id },
      data: { status: AppointmentStatus.CANCELADA },
    });
    return this.findById(id);
  }

  // ---------- Validaciones ----------

  private async validateSlot(dockId: string, startAt: Date, endAt: Date, excludeId?: string) {
    if (!(startAt instanceof Date) || isNaN(startAt.getTime()) || isNaN(endAt.getTime())) {
      throw new BadRequestException('Fechas inválidas');
    }
    if (endAt <= startAt) {
      throw new BadRequestException('La hora de fin debe ser posterior a la de inicio');
    }

    const dock = await this.prisma.dock.findUnique({ where: { id: dockId } });
    if (!dock) throw new NotFoundException('Muelle no encontrado');
    if (!dock.isEnabled) {
      throw new BadRequestException(`El ${dock.name} está fuera de uso — no se pueden agendar citas allí`);
    }

    // Horario de recibo (hora local de Colombia, UTC-5)
    const startHour = await this.settings.getNumber('dock.startHour');
    const endHour = await this.settings.getNumber('dock.endHour');
    const localStart = localHourMinutes(startAt);
    const localEnd = localHourMinutes(endAt);
    if (localStart < startHour || localEnd > endHour) {
      throw new BadRequestException(
        `El horario de recibo es de ${String(startHour).padStart(2, '0')}:00 a ${String(endHour).padStart(2, '0')}:00`,
      );
    }

    // Choques en el mismo muelle (solo citas vivas)
    const overlap = await this.prisma.dockAppointment.findFirst({
      where: {
        dockId,
        status: { in: ACTIVE_STATUSES },
        startAt: { lt: endAt },
        endAt: { gt: startAt },
        ...(excludeId ? { id: { not: excludeId } } : {}),
      },
      include: { dock: true },
    });
    if (overlap) {
      throw new BadRequestException(
        `El ${dock.name} ya tiene la cita ${overlap.code} (${overlap.partyName}) de ${fmtLocalTime(overlap.startAt)} a ${fmtLocalTime(overlap.endAt)}`,
      );
    }
  }

  private async nextCode(): Promise<string> {
    const last = await this.prisma.dockAppointment.findFirst({
      where: { code: { startsWith: 'CT-' } },
      orderBy: { code: 'desc' },
      select: { code: true },
    });
    const lastNum = last ? parseInt(last.code.slice(3), 10) : 0;
    return `CT-${String((Number.isNaN(lastNum) ? 0 : lastNum) + 1).padStart(4, '0')}`;
  }
}

/** Rango UTC del día local (Colombia, UTC-5). */
function localDayRange(dateStr: string): { from: Date; to: Date } {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr);
  if (!m) throw new BadRequestException(`Fecha inválida: ${dateStr}`);
  const from = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]), TZ_OFFSET_HOURS));
  return { from, to: new Date(from.getTime() + 24 * 3600_000) };
}

/** Hora local (0-23.x) de un instante UTC, fracción = minutos. */
function localHourMinutes(d: Date): number {
  return ((d.getUTCHours() - TZ_OFFSET_HOURS + 24) % 24) + d.getUTCMinutes() / 60;
}

function fmtLocalTime(d: Date): string {
  const h = (d.getUTCHours() - TZ_OFFSET_HOURS + 24) % 24;
  return `${String(h).padStart(2, '0')}:${String(d.getUTCMinutes()).padStart(2, '0')}`;
}
