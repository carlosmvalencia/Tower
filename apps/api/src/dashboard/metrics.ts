import { AppointmentStatus, ReturnReason } from '@prisma/client';
import { localDay } from '../common/local-time';

/** Margen para considerar puntual una llegada. */
export const PUNCTUAL_MIN = 15;
/** Fuera de este rango el tiempo de descargue es un error de registro, no una medición. */
export const UNLOAD_MIN_MINUTES = 1;
export const UNLOAD_MAX_MINUTES = 12 * 60;

export interface MetricsInput {
  dispatches: { confirmedAt: Date | null }[];
  /** Solo citas de RECIBO. */
  appointments: {
    status: AppointmentStatus;
    startAt: Date;
    arrivedAt: Date | null;
    departedAt: Date | null;
    partyName: string;
    customer: { name: string } | null;
  }[];
  receipts: { receivedAt: Date; confirmed: boolean; netKg: number; customer: { name: string } }[];
  crossDocks: { arrivedAt: Date; boxesIn: number; customer: { name: string } }[];
  crossDockExits: { dispatchedAt: Date; boxesOut: number }[];
  returns: { receivedAt: Date; reason: ReturnReason }[];
}

export interface DayMetrics {
  date: string;
  ordersPicked: number;
  partiesReceived: number;
  unloadMinutes: number;
  unloadCount: number;
  unloadExcluded: number;
  arrivals: number;
  punctual: number;
  noShows: number;
  netKgReceived: number;
  crossDockBoxesIn: number;
  crossDockBoxesOut: number;
  returns: number;
}

export interface Totals extends Omit<DayMetrics, 'date'> {
  unloadAvgMinutes: number | null;
  punctualPct: number | null;
}

export function dailyMetrics(days: string[], input: MetricsInput): DayMetrics[] {
  const rows = new Map<string, DayMetrics>(
    days.map((date) => [
      date,
      {
        date,
        ordersPicked: 0,
        partiesReceived: 0,
        unloadMinutes: 0,
        unloadCount: 0,
        unloadExcluded: 0,
        arrivals: 0,
        punctual: 0,
        noShows: 0,
        netKgReceived: 0,
        crossDockBoxesIn: 0,
        crossDockBoxesOut: 0,
        returns: 0,
      },
    ]),
  );
  const row = (d: Date | null) => (d ? rows.get(localDay(d)) : undefined);

  // Por día: quién llegó con cita, qué clientes cubren esas citas, y quién tiene entrada o descargue.
  const byCita = groups();
  const coveredCustomers = groups();
  const byDocument = groups();

  for (const d of input.dispatches) {
    const r = row(d.confirmedAt);
    if (r) r.ordersPicked++;
  }

  for (const a of input.appointments) {
    if (a.status === AppointmentStatus.NO_SHOW) {
      const r = row(a.startAt);
      if (r) r.noShows++;
      continue;
    }
    if (a.status === AppointmentStatus.CANCELADA || !a.arrivedAt) continue;

    const day = localDay(a.arrivedAt);
    byCita.add(day, a.partyName);
    if (a.customer) coveredCustomers.add(day, a.customer.name);

    const minutes = a.departedAt ? (a.departedAt.getTime() - a.arrivedAt.getTime()) / 60_000 : null;
    // "Completar" sin haber marcado "Llegó" deja ambas horas iguales: no hay hora real de llegada.
    const realArrival = minutes == null || minutes >= UNLOAD_MIN_MINUTES;
    if (realArrival) {
      const r = rows.get(day);
      if (r) {
        r.arrivals++;
        if (a.arrivedAt.getTime() <= a.startAt.getTime() + PUNCTUAL_MIN * 60_000) r.punctual++;
      }
    }
    if (minutes != null) {
      const r = row(a.departedAt);
      if (r) {
        if (realArrival && minutes <= UNLOAD_MAX_MINUTES) {
          r.unloadMinutes += minutes;
          r.unloadCount++;
        } else {
          r.unloadExcluded++;
        }
      }
    }
  }

  for (const e of input.receipts) {
    byDocument.add(localDay(e.receivedAt), e.customer.name);
    const r = row(e.receivedAt);
    if (r && e.confirmed) r.netKgReceived += e.netKg;
  }
  for (const c of input.crossDocks) {
    byDocument.add(localDay(c.arrivedAt), c.customer.name);
    const r = row(c.arrivedAt);
    if (r) r.crossDockBoxesIn += c.boxesIn;
  }
  for (const x of input.crossDockExits) {
    const r = row(x.dispatchedAt);
    if (r) r.crossDockBoxesOut += x.boxesOut;
  }
  for (const d of input.returns) {
    const r = row(d.receivedAt);
    if (r) r.returns++;
  }

  for (const r of rows.values()) {
    const parties = byCita.get(r.date);
    const covered = coveredCustomers.get(r.date);
    const extra = [...byDocument.get(r.date)].filter((c) => !parties.has(c) && !covered.has(c));
    r.partiesReceived = parties.size + extra.length;
    r.netKgReceived = Math.round(r.netKgReceived * 100) / 100;
  }
  return [...rows.values()];
}

export function totals(rows: DayMetrics[]): Totals {
  const sum = (k: Exclude<keyof DayMetrics, 'date'>) => rows.reduce((s, r) => s + r[k], 0);
  const unloadMinutes = sum('unloadMinutes');
  const unloadCount = sum('unloadCount');
  const arrivals = sum('arrivals');
  const punctual = sum('punctual');
  return {
    ordersPicked: sum('ordersPicked'),
    partiesReceived: sum('partiesReceived'),
    unloadMinutes,
    unloadCount,
    unloadExcluded: sum('unloadExcluded'),
    arrivals,
    punctual,
    noShows: sum('noShows'),
    netKgReceived: Math.round(sum('netKgReceived') * 100) / 100,
    crossDockBoxesIn: sum('crossDockBoxesIn'),
    crossDockBoxesOut: sum('crossDockBoxesOut'),
    returns: sum('returns'),
    unloadAvgMinutes: unloadCount ? Math.round(unloadMinutes / unloadCount) : null,
    punctualPct: arrivals ? Math.round((punctual / arrivals) * 100) : null,
  };
}

function groups() {
  const map = new Map<string, Set<string>>();
  return {
    add(day: string, name: string) {
      if (!map.has(day)) map.set(day, new Set());
      map.get(day)!.add(normalizeName(name));
    },
    get: (day: string) => map.get(day) ?? new Set<string>(),
  };
}

/** "Cárnicos del Valle S.A.S." y "carnicos del valle sas" son el mismo. */
export function normalizeName(name: string): string {
  return name
    .normalize('NFD')
    .replace(/[\u0300-\u036f.,]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}
