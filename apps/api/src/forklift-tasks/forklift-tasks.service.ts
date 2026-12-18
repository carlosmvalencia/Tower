import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { AssetCategory, ForkliftTaskStatus as S, Prisma, SystemModule, UserRole } from '@prisma/client';
import { AuthenticatedUser } from '../auth/types';
import { localDay, localDayRange } from '../common/local-time';
import { PrismaService } from '../prisma/prisma.service';
import { CreateForkliftTaskDto, FinishForkliftTaskDto, ListForkliftTasksQueryDto, UpdateForkliftTaskDto } from './dto/forklift-task.dto';

const include = {
  assignedTo: { select: { id: true, fullName: true } },
  customer: { select: { id: true, code: true, name: true } },
  asset: { select: { id: true, code: true, name: true } },
};

const OPEN: S[] = [S.PENDIENTE, S.EN_CURSO];

/** Quién puede recibir tareas: el ADMIN o quien tenga el módulo. */
const OPERATOR: Prisma.UserWhereInput = {
  isActive: true,
  OR: [{ role: UserRole.ADMIN }, { modules: { has: SystemModule.FORKLIFT_TASKS } }],
};

@Injectable()
export class ForkliftTasksService {
  constructor(private readonly prisma: PrismaService) {}

  async list(query: ListForkliftTasksQueryDto) {
    const who = query.assignedToId ? { assignedToId: query.assignedToId } : {};
    if (query.scope === 'open') {
      return this.prisma.forkliftTask.findMany({
        where: { ...who, status: { in: OPEN } },
        // Urgentes primero; luego la más antigua.
        orderBy: [{ urgent: 'desc' }, { createdAt: 'asc' }],
        include,
      });
    }
    const { from, to } = localDayRange(query.date ?? localDay(new Date()));
    const range = { gte: from, lt: to };
    return this.prisma.forkliftTask.findMany({
      where: {
        ...who,
        OR: [
          { status: S.TERMINADA, finishedAt: range },
          { status: S.CANCELADA, cancelledAt: range },
        ],
      },
      orderBy: { updatedAt: 'desc' },
      include,
    });
  }

  async findById(id: string) {
    const task = await this.prisma.forkliftTask.findUnique({ where: { id }, include });
    if (!task) throw new NotFoundException('Tarea no encontrada');
    return task;
  }

  operators() {
    return this.prisma.user.findMany({
      where: OPERATOR,
      orderBy: { fullName: 'asc' },
      select: { id: true, fullName: true },
    });
  }

  forklifts() {
    return this.prisma.asset.findMany({
      where: { category: AssetCategory.MONTACARGAS, isActive: true },
      orderBy: { name: 'asc' },
      select: { id: true, code: true, name: true },
    });
  }

  async create(dto: CreateForkliftTaskDto, user: AuthenticatedUser) {
    await this.validate(dto);
    const createdBy = await this.userName(user);
    for (let attempt = 1; ; attempt++) {
      const last = await this.prisma.forkliftTask.findFirst({ orderBy: { code: 'desc' }, select: { code: true } });
      const next = last ? Number(last.code.slice(3)) + 1 : 1;
      try {
        return await this.prisma.forkliftTask.create({
          data: {
            ...fields(dto),
            type: dto.type,
            environment: dto.environment,
            fromLocation: dto.fromLocation,
            toLocation: dto.toLocation,
            assignedToId: dto.assignedToId,
            code: `TM-${String(next).padStart(5, '0')}`,
            createdById: user.id,
            createdBy,
          },
          include,
        });
      } catch (e) {
        // Otra persona tomó el mismo consecutivo al tiempo.
        const taken = e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002';
        if (!taken || attempt >= 5) throw e;
      }
    }
  }

  /** Editar o reasignar. Si se reasigna una en curso, vuelve a quedar pendiente. */
  async update(id: string, dto: UpdateForkliftTaskDto) {
    const current = await this.findById(id);
    if (!OPEN.includes(current.status)) throw new BadRequestException('La tarea ya está cerrada');
    await this.validate(dto);
    const reassigned = dto.assignedToId !== undefined && dto.assignedToId !== current.assignedToId;
    const back = reassigned && current.status === S.EN_CURSO;
    const { count } = await this.prisma.forkliftTask.updateMany({
      where: { id, status: current.status },
      data: { ...fields(dto), ...(back ? { status: S.PENDIENTE, startedAt: null } : {}) },
    });
    if (count === 0) throw new BadRequestException(CHANGED);
    return this.findById(id);
  }

  async start(id: string, user: AuthenticatedUser) {
    const task = await this.findById(id);
    assertAssignee(task.assignedToId, user, 'iniciar');
    if (task.status !== S.PENDIENTE) throw new BadRequestException('Solo se inicia una tarea pendiente');
    const busy = await this.prisma.forkliftTask.findFirst({
      where: { assignedToId: task.assignedToId, status: S.EN_CURSO },
      select: { code: true },
    });
    if (busy) throw new BadRequestException(`Primero termina la tarea ${busy.code}`);
    return this.move(id, S.PENDIENTE, {
      status: S.EN_CURSO,
      startedAt: new Date(),
      startedById: user.id,
      startedBy: await this.userName(user),
    });
  }

  async finish(id: string, dto: FinishForkliftTaskDto, user: AuthenticatedUser) {
    const task = await this.findById(id);
    assertAssignee(task.assignedToId, user, 'terminar');
    if (task.status !== S.EN_CURSO) throw new BadRequestException('Primero inicia la tarea');
    return this.move(id, S.EN_CURSO, {
      status: S.TERMINADA,
      finishedAt: new Date(),
      finishedById: user.id,
      finishedBy: await this.userName(user),
      finishNote: dto.note || null,
    });
  }

  /** Borra la tarea del todo (solo el administrador; lo controla la ruta). */
  async remove(id: string) {
    await this.findById(id);
    await this.prisma.forkliftTask.delete({ where: { id } });
    return { ok: true };
  }

  async cancel(id: string, reason: string, user: AuthenticatedUser) {
    const task = await this.findById(id);
    if (!OPEN.includes(task.status)) throw new BadRequestException('La tarea ya está cerrada');
    return this.move(id, task.status, {
      status: S.CANCELADA,
      cancelledAt: new Date(),
      cancelledBy: await this.userName(user),
      cancelReason: reason,
    });
  }

  // ---------- Helpers ----------

  /** El filtro por estado evita que dos personas cambien la misma tarea a la vez. */
  private async move(id: string, from: S, data: Prisma.ForkliftTaskUpdateManyMutationInput) {
    const { count } = await this.prisma.forkliftTask.updateMany({ where: { id, status: from }, data });
    if (count === 0) throw new BadRequestException(CHANGED);
    return this.findById(id);
  }

  private async validate(dto: UpdateForkliftTaskDto) {
    if (dto.assignedToId && !(await this.prisma.user.count({ where: { ...OPERATOR, id: dto.assignedToId } }))) {
      throw new BadRequestException('Esa persona no está activa o no tiene habilitadas las tareas de montacargas');
    }
    if (dto.assetId && !(await this.prisma.asset.count({ where: { id: dto.assetId, category: AssetCategory.MONTACARGAS } }))) {
      throw new BadRequestException('El montacargas no existe');
    }
    if (dto.customerId && !(await this.prisma.customer.count({ where: { id: dto.customerId } }))) {
      throw new BadRequestException('El cliente no existe');
    }
  }

  private async userName(user: AuthenticatedUser): Promise<string> {
    const found = await this.prisma.user.findUnique({ where: { id: user.id }, select: { fullName: true } });
    return found?.fullName ?? user.email;
  }
}

/** Inicia y termina solo el montacarguista asignado: así queda su usuario en el registro. */
function assertAssignee(assignedToId: string, user: AuthenticatedUser, action: string) {
  if (user.id !== assignedToId) {
    throw new ForbiddenException(`Solo el montacarguista asignado puede ${action} esta tarea. Si no está, reasígnala`);
  }
}

const CHANGED = 'La tarea cambió mientras tanto — recarga la página';

/** Campos del formulario; los opcionales vacíos quedan en null. */
function fields(dto: UpdateForkliftTaskDto) {
  const opt = (v: string | null | undefined) => (v === undefined ? undefined : v || null);
  return {
    type: dto.type,
    environment: dto.environment,
    fromLocation: dto.fromLocation,
    toLocation: dto.toLocation,
    pallets: dto.pallets,
    palletCode: dto.palletCode === undefined ? undefined : dto.palletCode?.toUpperCase() || null,
    customerId: opt(dto.customerId),
    description: opt(dto.description),
    assignedToId: dto.assignedToId,
    assetId: opt(dto.assetId),
    urgent: dto.urgent,
    notes: opt(dto.notes),
  } satisfies Prisma.ForkliftTaskUncheckedUpdateManyInput;
}
