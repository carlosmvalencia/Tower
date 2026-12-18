import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import {
  Prisma,
  RoutineFrequency,
  RoutinePlan,
  RoutineTaskStatus as S,
  SystemModule,
  UserRole,
} from '@prisma/client';
import { AuthenticatedUser } from '../auth/types';
import { addDays, localDay } from '../common/local-time';
import { PrismaService } from '../prisma/prisma.service';
import { StorageService } from '../storage/storage.service';
import {
  CreateRoutinePlanDto,
  FinishRoutineTaskDto,
  ListRoutineTasksQueryDto,
  UpdateRoutinePlanDto,
} from './dto/routine.dto';
import { dateOnly, nextOccurrence, occurrences, Schedule, toDate } from './routine-schedule';

/** Tareas creadas por adelantado: el cronograma muestra el próximo mes. */
const HORIZON_DAYS = 31;
/** Se puede marcar hecha hasta con una semana de anticipación. */
const EARLY_DAYS = 7;
const MAX_RANGE_DAYS = 62;

/** Quién puede ser responsable: el ADMIN o quien tenga el módulo de mantenimiento. */
const PEOPLE: Prisma.UserWhereInput = {
  isActive: true,
  OR: [{ role: UserRole.ADMIN }, { modules: { has: SystemModule.MAINTENANCE } }],
};

const planInclude = {
  asset: { select: { id: true, code: true, name: true, category: true } },
  responsible: { select: { id: true, fullName: true } },
};

const taskInclude = {
  plan: {
    select: {
      id: true,
      code: true,
      kind: true,
      name: true,
      area: true,
      instructions: true,
      asset: { select: { id: true, code: true, name: true, category: true } },
    },
  },
  responsible: { select: { id: true, fullName: true } },
  _count: { select: { photos: true } },
};

type TaskRow = Prisma.RoutineTaskGetPayload<{ include: typeof taskInclude }>;

@Injectable()
export class RoutinesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
  ) {}

  // ================= Planes =================

  async listPlans() {
    await this.sync();
    const today = localDay(new Date());
    const [plans, overdue] = await Promise.all([
      this.prisma.routinePlan.findMany({
        orderBy: [{ isActive: 'desc' }, { kind: 'asc' }, { area: 'asc' }, { name: 'asc' }],
        include: planInclude,
      }),
      this.prisma.routineTask.groupBy({
        by: ['planId'],
        where: { status: S.PENDIENTE, dueDate: { lt: toDate(today) } },
        _count: { _all: true },
      }),
    ]);
    return plans.map((p) => ({
      ...presentPlan(p),
      nextDate: p.isActive ? nextOccurrence(schedule(p), today) : null,
      overdue: overdue.find((o) => o.planId === p.id)?._count._all ?? 0,
    }));
  }

  people() {
    return this.prisma.user.findMany({
      where: PEOPLE,
      orderBy: { fullName: 'asc' },
      select: { id: true, fullName: true },
    });
  }

  async createPlan(dto: CreateRoutinePlanDto, user: AuthenticatedUser) {
    const data = await this.planData(dto);
    const createdBy = await this.userName(user);
    for (let attempt = 1; ; attempt++) {
      const last = await this.prisma.routinePlan.findFirst({ orderBy: { code: 'desc' }, select: { code: true } });
      const next = last ? Number(last.code.slice(3)) + 1 : 1;
      try {
        const plan = await this.prisma.routinePlan.create({
          data: {
            kind: dto.kind,
            name: dto.name,
            area: dto.area,
            frequency: dto.frequency,
            responsibleId: dto.responsibleId,
            ...data,
            startDate: toDate(dto.startDate),
            code: `CR-${String(next).padStart(4, '0')}`,
            createdById: user.id,
            createdBy,
          },
        });
        await this.generate(plan);
        return this.findPlan(plan.id);
      } catch (e) {
        // Otra persona tomó el mismo consecutivo al tiempo.
        const taken = e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002';
        if (!taken || attempt >= 5) throw e;
      }
    }
  }

  /**
   * Editar un plan rehace sus fechas desde hoy: se borran las pendientes que
   * aún no llegan (salvo las que ya tienen fotos) y se vuelven a crear.
   * Lo ya hecho y lo atrasado no se toca.
   */
  async updatePlan(id: string, dto: UpdateRoutinePlanDto) {
    const current = await this.findPlan(id);
    const data = await this.planData(dto, current);
    const today = localDay(new Date());
    const plan = await this.prisma.$transaction(async (tx) => {
      const updated = await tx.routinePlan.update({
        where: { id },
        data: {
          kind: dto.kind,
          name: dto.name,
          area: dto.area,
          frequency: dto.frequency,
          responsibleId: dto.responsibleId,
          isActive: dto.isActive,
          ...data,
          generatedUntil: null,
        },
      });
      await tx.routineTask.deleteMany({
        where: { planId: id, status: S.PENDIENTE, dueDate: { gte: toDate(today) }, photos: { none: {} } },
      });
      // El nuevo responsable también recibe lo atrasado.
      if (dto.responsibleId !== undefined || dto.team !== undefined) {
        await tx.routineTask.updateMany({
          where: { planId: id, status: S.PENDIENTE },
          data: { responsibleId: updated.responsibleId, team: updated.team },
        });
      }
      return updated;
    });
    await this.generate(plan);
    return this.findPlan(id);
  }

  /** Solo el ADMIN (lo controla la ruta). Con historial no se borra: se desactiva. */
  async removePlan(id: string) {
    await this.findPlan(id);
    const history = await this.prisma.routineTask.count({ where: { planId: id, status: { not: S.PENDIENTE } } });
    if (history > 0) {
      throw new BadRequestException('Este plan ya tiene tareas hechas o registradas: desactívalo para conservar el historial');
    }
    const photos = await this.prisma.photo.findMany({ where: { routineTask: { planId: id } }, select: { key: true } });
    await this.prisma.$transaction([
      this.prisma.routineTask.deleteMany({ where: { planId: id } }),
      this.prisma.routinePlan.delete({ where: { id } }),
    ]);
    await Promise.all(photos.map((p) => this.storage.remove(p.key).catch(() => undefined)));
    return { ok: true };
  }

  // ================= Tareas =================

  async listTasks(query: ListRoutineTasksQueryDto, user: AuthenticatedUser) {
    await this.sync();
    const today = toDate(localDay(new Date()));
    let where: Prisma.RoutineTaskWhereInput;
    if (query.scope === 'mine') {
      where = { responsibleId: user.id, status: S.PENDIENTE, dueDate: { lte: today } };
    } else if (query.scope === 'overdue') {
      where = { status: S.PENDIENTE, dueDate: { lt: today } };
    } else {
      if (!query.from || !query.to || query.from > query.to) throw new BadRequestException('Indica el rango de fechas');
      if (addDays(query.from, MAX_RANGE_DAYS) < query.to) throw new BadRequestException(`Máximo ${MAX_RANGE_DAYS} días`);
      where = { dueDate: { gte: toDate(query.from), lte: toDate(query.to) } };
    }
    const tasks = await this.prisma.routineTask.findMany({
      where,
      orderBy: [{ dueDate: 'asc' }, { createdAt: 'asc' }],
      include: taskInclude,
    });
    return tasks.map(presentTask);
  }

  async findTask(id: string) {
    const task = await this.prisma.routineTask.findUnique({
      where: { id },
      include: { ...taskInclude, photos: { orderBy: { createdAt: 'asc' } } },
    });
    if (!task) throw new NotFoundException('Tarea no encontrada');
    const photos = await Promise.all(task.photos.map(async (p) => ({ ...p, url: await this.storage.getReadUrl(p.key) })));
    return { ...presentTask(task), photos };
  }

  /** Solo el responsable la marca hecha: así queda su usuario y la hora. */
  async finish(id: string, dto: FinishRoutineTaskDto, user: AuthenticatedUser) {
    const task = await this.findTask(id);
    if (task.responsibleId !== user.id) {
      throw new ForbiddenException('Solo el responsable puede marcar esta tarea como hecha. Si no está, reasígnala');
    }
    if (task.status !== S.PENDIENTE) throw new BadRequestException('La tarea ya está cerrada');
    if (task.dueDate > addDays(localDay(new Date()), EARLY_DAYS)) {
      throw new BadRequestException(`Esta tarea es para el ${task.dueDate}: se puede marcar hasta con ${EARLY_DAYS} días de anticipación`);
    }
    await this.move(id, {
      status: S.HECHA,
      doneAt: new Date(),
      doneById: user.id,
      doneBy: await this.userName(user),
      notes: dto.notes || null,
      team: dto.team ?? task.team,
      providerName: dto.providerName || null,
      cost: dto.cost ?? null,
    });
    return this.findTask(id);
  }

  async skip(id: string, reason: string, user: AuthenticatedUser) {
    const task = await this.findTask(id);
    if (task.status !== S.PENDIENTE) throw new BadRequestException('La tarea ya está cerrada');
    await this.move(id, {
      status: S.NO_REALIZADA,
      skippedAt: new Date(),
      skippedBy: await this.userName(user),
      skipReason: reason,
    });
    return this.findTask(id);
  }

  async reassign(id: string, responsibleId: string) {
    const task = await this.findTask(id);
    if (task.status !== S.PENDIENTE) throw new BadRequestException('La tarea ya está cerrada');
    await this.assertPerson(responsibleId);
    await this.move(id, { responsibleId });
    return this.findTask(id);
  }

  // ---------- Fotos (opcionales) ----------

  async addPhoto(id: string, file: Express.Multer.File | undefined, user: AuthenticatedUser) {
    if (!file) throw new BadRequestException('Adjunta la foto');
    const task = await this.findTask(id);
    this.assertCanTouchPhotos(task, user);
    const key = await this.storage.save('routines', file.buffer, file.originalname, file.mimetype);
    const photo = await this.prisma.photo.create({ data: { key, routineTaskId: id, createdById: user.id } });
    return { ...photo, url: await this.storage.getReadUrl(key) };
  }

  async removePhoto(id: string, photoId: string, user: AuthenticatedUser) {
    const task = await this.findTask(id);
    this.assertCanTouchPhotos(task, user);
    const photo = await this.prisma.photo.findFirst({ where: { id: photoId, routineTaskId: id } });
    if (!photo) throw new NotFoundException('Foto no encontrada');
    await this.prisma.photo.delete({ where: { id: photoId } });
    await this.storage.remove(photo.key);
    return { ok: true };
  }

  // ================= Resumen (inicio y tablero) =================

  async summary(user?: AuthenticatedUser) {
    await this.sync();
    const today = toDate(localDay(new Date()));
    const [dueToday, overdue, mine] = await Promise.all([
      this.prisma.routineTask.count({ where: { status: S.PENDIENTE, dueDate: today } }),
      this.prisma.routineTask.count({ where: { status: S.PENDIENTE, dueDate: { lt: today } } }),
      user
        ? this.prisma.routineTask.count({ where: { responsibleId: user.id, status: S.PENDIENTE, dueDate: { lte: today } } })
        : Promise.resolve(0),
    ]);
    return { dueToday, overdue, mine };
  }

  /**
   * Crea las fechas que faltan hasta un mes adelante. Es idempotente
   * (planId + fecha es único), así que puede correr en cualquier consulta.
   */
  async sync() {
    const until = addDays(localDay(new Date()), HORIZON_DAYS);
    const plans = await this.prisma.routinePlan.findMany({
      where: { isActive: true, OR: [{ generatedUntil: null }, { generatedUntil: { lt: toDate(until) } }] },
    });
    for (const plan of plans) await this.generate(plan);
  }

  // ---------- Helpers ----------

  private async generate(plan: RoutinePlan) {
    if (!plan.isActive) return;
    const today = localDay(new Date());
    const until = addDays(today, HORIZON_DAYS);
    // Si ya se habían creado, se sigue desde ahí (así lo no hecho queda atrasado).
    const from = plan.generatedUntil ? addDays(dateOnly(plan.generatedUntil), 1) : today;
    const dates = occurrences(schedule(plan), from, until);
    if (dates.length) {
      await this.prisma.routineTask.createMany({
        data: dates.map((d) => ({ planId: plan.id, dueDate: toDate(d), responsibleId: plan.responsibleId, team: plan.team })),
        skipDuplicates: true,
      });
    }
    await this.prisma.routinePlan.updateMany({
      where: { id: plan.id, generatedUntil: plan.generatedUntil },
      data: { generatedUntil: toDate(until) },
    });
  }

  private async findPlan(id: string) {
    const plan = await this.prisma.routinePlan.findUnique({ where: { id }, include: planInclude });
    if (!plan) throw new NotFoundException('Plan no encontrado');
    return presentPlan(plan);
  }

  /** Revisa y arma los campos opcionales del plan; `current` al editar. */
  private async planData(dto: UpdateRoutinePlanDto, current?: ReturnType<typeof presentPlan>) {
    const frequency = dto.frequency ?? current?.frequency;
    const weekdays = dto.weekdays ?? current?.weekdays ?? [];
    if (frequency === RoutineFrequency.SEMANAL && weekdays.length === 0) {
      throw new BadRequestException('Elige al menos un día de la semana');
    }
    if (dto.startDate && dateOnly(toDate(dto.startDate)) !== dto.startDate) throw new BadRequestException('Fecha inválida');
    if (dto.responsibleId !== undefined) await this.assertPerson(dto.responsibleId);
    if (dto.assetId && !(await this.prisma.asset.count({ where: { id: dto.assetId } }))) {
      throw new BadRequestException('El equipo no existe');
    }
    return {
      assetId: dto.assetId === undefined ? undefined : dto.assetId || null,
      instructions: dto.instructions === undefined ? undefined : dto.instructions || null,
      every: dto.every,
      weekdays: frequency === RoutineFrequency.SEMANAL ? [...weekdays].sort() : [],
      startDate: dto.startDate ? toDate(dto.startDate) : undefined,
      team: dto.team,
    };
  }

  private async assertPerson(userId: string) {
    if (!(await this.prisma.user.count({ where: { ...PEOPLE, id: userId } }))) {
      throw new BadRequestException('Esa persona no está activa o no tiene habilitado el módulo de mantenimiento');
    }
  }

  /** Fotos: el responsable o un supervisor, mientras la tarea no se haya descartado. */
  private assertCanTouchPhotos(task: { responsibleId: string; status: S }, user: AuthenticatedUser) {
    const supervisor = user.role === UserRole.ADMIN || user.role === UserRole.SUPERVISOR;
    if (task.responsibleId !== user.id && !supervisor) {
      throw new ForbiddenException('Solo el responsable o un supervisor pueden cambiar las fotos');
    }
    if (task.status === S.NO_REALIZADA) throw new BadRequestException('La tarea quedó como no realizada');
  }

  /** Solo cambia si sigue pendiente: evita que dos personas la cierren a la vez. */
  private async move(id: string, data: Prisma.RoutineTaskUncheckedUpdateManyInput) {
    const { count } = await this.prisma.routineTask.updateMany({ where: { id, status: S.PENDIENTE }, data });
    if (count === 0) throw new BadRequestException('La tarea cambió mientras tanto — recarga la página');
  }

  private async userName(user: AuthenticatedUser): Promise<string> {
    const found = await this.prisma.user.findUnique({ where: { id: user.id }, select: { fullName: true } });
    return found?.fullName ?? user.email;
  }
}

function schedule(p: Pick<RoutinePlan, 'frequency' | 'every' | 'weekdays' | 'startDate'>): Schedule {
  return { frequency: p.frequency, every: p.every, weekdays: p.weekdays, startDate: dateOnly(p.startDate) };
}

function presentPlan<T extends RoutinePlan>(p: T) {
  return {
    ...p,
    startDate: dateOnly(p.startDate),
    generatedUntil: p.generatedUntil ? dateOnly(p.generatedUntil) : null,
  };
}

function presentTask<T extends Pick<TaskRow, 'dueDate' | 'cost'>>(t: T) {
  return { ...t, dueDate: dateOnly(t.dueDate), cost: t.cost == null ? null : Number(t.cost) };
}
