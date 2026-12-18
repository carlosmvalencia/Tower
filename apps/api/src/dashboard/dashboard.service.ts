import { BadRequestException, Injectable } from '@nestjs/common';
import {
  AppointmentPurpose,
  AppointmentStatus,
  AssetCategory,
  CrossDockStatus,
  DispatchStatus,
  ExpectedReturnStatus,
  MaintenanceStatus,
  Prisma,
  ReceiptStatus,
  ReturnStatus,
  StockMovementType,
} from '@prisma/client';
import { addDays, eachDay, localDay, localDayRange } from '../common/local-time';
import { WITHOUT_REPORT } from '../crossdock/crossdock.service';
import { RoutinesService } from '../maintenance/routines.service';
import { PrismaService } from '../prisma/prisma.service';
import { StorageControlService } from '../storage-control/storage-control.service';
import { dailyMetrics, MetricsInput, PUNCTUAL_MIN, totals } from './metrics';

const MAX_DAYS = 92;
const EXPIRY_DAYS = 30;
const customerName = { select: { name: true } };

@Injectable()
export class DashboardService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storageControl: StorageControlService,
    private readonly routines: RoutinesService,
  ) {}

  async overview(from: string, to: string) {
    localDayRange(from);
    localDayRange(to);
    if (to < from) throw new BadRequestException('La fecha final debe ser igual o posterior a la inicial');
    const days = eachDay(from, to);
    if (days.length > MAX_DAYS) throw new BadRequestException(`El rango máximo es de ${MAX_DAYS} días`);

    // Se consulta también el período anterior, de igual duración, para comparar.
    const prevFrom = addDays(from, -days.length);
    const input = await this.load({ gte: localDayRange(prevFrom).from, lt: localDayRange(to).to });
    const rows = dailyMetrics(eachDay(prevFrom, to), input);
    const current = rows.slice(days.length);

    const byReason = new Map<string, number>();
    for (const r of input.returns) {
      if (localDay(r.receivedAt) >= from) byReason.set(r.reason, (byReason.get(r.reason) ?? 0) + 1);
    }

    return {
      from,
      to,
      previousFrom: prevFrom,
      previousTo: addDays(from, -1),
      punctualMinutes: PUNCTUAL_MIN,
      totals: totals(current),
      previous: totals(rows.slice(0, days.length)),
      days: current.map((r) => ({
        ...r,
        unloadAvgMinutes: r.unloadCount ? Math.round(r.unloadMinutes / r.unloadCount) : null,
      })),
      returnsByReason: [...byReason]
        .map(([reason, count]) => ({ reason, count }))
        .sort((a, b) => b.count - a.count),
    };
  }

  private async load(range: { gte: Date; lt: Date }): Promise<MetricsInput> {
    const [dispatches, appointments, receipts, crossDocks, crossDockExits, returns] = await Promise.all([
      this.prisma.dispatch.findMany({
        where: { status: DispatchStatus.CONFIRMED, confirmedAt: range },
        select: { confirmedAt: true },
      }),
      this.prisma.dockAppointment.findMany({
        where: {
          purpose: AppointmentPurpose.RECIBO,
          OR: [{ startAt: range }, { arrivedAt: range }, { departedAt: range }],
        },
        select: {
          status: true,
          startAt: true,
          arrivedAt: true,
          departedAt: true,
          partyName: true,
          customer: customerName,
        },
      }),
      this.prisma.receipt.findMany({
        where: { status: { not: ReceiptStatus.CANCELLED }, receivedAt: range },
        select: { receivedAt: true, status: true, customer: customerName, lines: { select: { netKg: true } } },
      }),
      this.prisma.crossDockReceipt.findMany({
        where: { status: { not: CrossDockStatus.CANCELLED }, arrivedAt: range },
        select: { arrivedAt: true, boxesIn: true, customer: customerName },
      }),
      this.prisma.crossDockDispatch.findMany({
        where: { dispatchedAt: range, crossDockReceipt: { status: { not: CrossDockStatus.CANCELLED } } },
        select: { dispatchedAt: true, boxesOut: true },
      }),
      this.prisma.returnRecord.findMany({
        where: { status: { not: ReturnStatus.ANULADA }, receivedAt: range },
        select: { receivedAt: true, reason: true },
      }),
    ]);
    return {
      dispatches,
      appointments,
      receipts: receipts.map((r) => ({
        receivedAt: r.receivedAt,
        confirmed: r.status === ReceiptStatus.CONFIRMED,
        customer: r.customer,
        netKg: r.lines.reduce((s, l) => s + Number(l.netKg ?? 0), 0),
      })),
      crossDocks,
      crossDockExits,
      returns,
    };
  }

  /** Foto del momento: no depende del rango elegido. */
  async now() {
    const today = localDay(new Date());
    const todayRange = localDayRange(today);
    const day = { gte: todayRange.from, lt: todayRange.to };

    const [occupancy, appointments, crossDocks, openReturns, oldReturns, overdue, forklifts, expiry, expected, lateExpected, withoutReport, toRedispatch, forkliftTasks, routines] =
      await Promise.all([
        this.storageControl.occupancy(today, today),
        this.prisma.dockAppointment.groupBy({ by: ['status'], where: { startAt: day }, _count: { _all: true } }),
        this.prisma.crossDockReceipt.findMany({
          where: { status: CrossDockStatus.OPEN },
          select: { boxesIn: true, dispatches: { select: { boxesOut: true } } },
        }),
        this.prisma.returnRecord.count({ where: openReturn() }),
        this.prisma.returnRecord.count({
          where: { ...openReturn(), receivedAt: { lt: localDayRange(addDays(today, -7)).from } },
        }),
        this.prisma.maintenance.count({
          where: {
            status: { in: [MaintenanceStatus.SCHEDULED, MaintenanceStatus.IN_PROGRESS] },
            // scheduledDate se guarda como fecha sin hora (00:00 UTC)
            scheduledDate: { lt: new Date(`${today}T00:00:00Z`) },
          },
        }),
        this.prisma.asset.findMany({
          where: { category: AssetCategory.MONTACARGAS, isActive: true },
          orderBy: { name: 'asc' },
          select: {
            id: true,
            name: true,
            preOpChecks: {
              where: { checkedAt: day },
              orderBy: { checkedAt: 'desc' },
              take: 1,
              select: { id: true, status: true },
            },
          },
        }),
        this.expiringLots(today),
        this.prisma.expectedReturn.count({ where: { status: ExpectedReturnStatus.PENDIENTE } }),
        this.prisma.expectedReturn.count({
          where: { status: ExpectedReturnStatus.PENDIENTE, occurredAt: { lt: todayRange.from } },
        }),
        this.prisma.crossDockReceipt.count({ where: WITHOUT_REPORT }),
        this.prisma.returnRecord.count({ where: { status: ReturnStatus.LISTO_REDESPACHO } }),
        this.prisma.forkliftTask.groupBy({
          by: ['status', 'urgent'],
          where: { status: { in: ['PENDIENTE', 'EN_CURSO'] } },
          _count: { _all: true },
        }),
        this.routines.summary(),
      ]);

    const count = (s: AppointmentStatus) => appointments.find((a) => a.status === s)?._count._all ?? 0;
    return {
      date: today,
      occupancy: occupancy.days[0],
      appointments: {
        scheduled: count(AppointmentStatus.PROGRAMADA),
        atDock: count(AppointmentStatus.EN_MUELLE),
        completed: count(AppointmentStatus.COMPLETADA),
        noShow: count(AppointmentStatus.NO_SHOW),
      },
      crossDock: {
        open: crossDocks.length,
        withoutReport,
        boxesPending: crossDocks.reduce(
          (s, c) => s + c.boxesIn - c.dispatches.reduce((x, d) => x + d.boxesOut, 0),
          0,
        ),
      },
      // late: salieron en un rutero de días anteriores y bodega aún no las recibe
      returns: { open: openReturns, olderThan7Days: oldReturns, expected, late: lateExpected, toRedispatch },
      maintenanceOverdue: overdue,
      forkliftTasks: {
        pending: forkliftTasks.filter((t) => t.status === 'PENDIENTE').reduce((s, t) => s + t._count._all, 0),
        urgent: forkliftTasks.filter((t) => t.status === 'PENDIENTE' && t.urgent).reduce((s, t) => s + t._count._all, 0),
        inProgress: forkliftTasks.filter((t) => t.status === 'EN_CURSO').reduce((s, t) => s + t._count._all, 0),
      },
      // Cronograma de aseo y preventivos
      routines: { dueToday: routines.dueToday, overdue: routines.overdue },
      forklifts: forklifts.map((f) => ({
        id: f.id,
        name: f.name,
        check: f.preOpChecks[0] ?? null,
      })),
      expiry,
    };
  }

  /** Lotes con saldo que ya vencieron o vencen en los próximos 30 días. */
  private async expiringLots(today: string) {
    const start = new Date(`${today}T00:00:00Z`);
    const limit = new Date(start.getTime() + EXPIRY_DAYS * 86_400_000);
    const lots = await this.prisma.lot.findMany({
      where: { expiryDate: { lte: limit } },
      select: { id: true, expiryDate: true },
    });
    if (lots.length === 0) return { expired: 0, soon: 0 };

    const moves = await this.prisma.stockMovement.groupBy({
      by: ['lotId', 'type'],
      where: { lotId: { in: lots.map((l) => l.id) } },
      _sum: { qty: true },
    });
    const balance = new Map<string, Prisma.Decimal>();
    for (const m of moves) {
      const qty = m._sum?.qty ?? new Prisma.Decimal(0);
      const inbound = m.type === StockMovementType.IN || m.type === StockMovementType.ADJUST_IN;
      const prev = balance.get(m.lotId!) ?? new Prisma.Decimal(0);
      balance.set(m.lotId!, inbound ? prev.add(qty) : prev.sub(qty));
    }
    const withStock = lots.filter((l) => balance.get(l.id)?.gt(0));
    const expired = withStock.filter((l) => l.expiryDate! < start).length;
    return { expired, soon: withStock.length - expired };
  }
}

function openReturn() {
  // Las listas para redespacho siguen físicamente en bodega.
  return {
    status: { in: [ReturnStatus.EN_BODEGA, ReturnStatus.DESTRUCCION_AUTORIZADA, ReturnStatus.LISTO_REDESPACHO] },
  };
}
