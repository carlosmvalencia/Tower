import { RoutineFrequency } from '@prisma/client';

/** Cada cuánto se repite una tarea del cronograma. Fechas AAAA-MM-DD (día local). */
export interface Schedule {
  frequency: RoutineFrequency;
  every: number;
  /** SEMANAL: 1 = lunes … 7 = domingo. */
  weekdays: number[];
  /** Primer día posible. En MENSUAL también fija el día del mes. */
  startDate: string;
}

const DAY_MS = 86_400_000;
const ms = (d: string) => Date.parse(`${d}T00:00:00Z`);
const ymd = (t: number) => new Date(t).toISOString().slice(0, 10);

/** Día de la semana ISO: 1 = lunes … 7 = domingo. */
export function isoWeekday(d: string): number {
  return ((new Date(ms(d)).getUTCDay() + 6) % 7) + 1;
}

/** Fecha guardada como DATE (00:00 UTC) → AAAA-MM-DD. */
export function dateOnly(d: Date): string {
  return d.toISOString().slice(0, 10);
}

/** AAAA-MM-DD → valor para una columna DATE. */
export function toDate(d: string): Date {
  return new Date(ms(d));
}

/**
 * Fechas en que toca la tarea entre `from` y `to` (ambas incluidas),
 * nunca antes de `startDate`. `limit` corta la búsqueda (p. ej. solo la próxima).
 */
export function occurrences(s: Schedule, from: string, to: string, limit = Infinity): string[] {
  const every = Math.max(1, s.every);
  const lo = from > s.startDate ? from : s.startDate;
  const out: string[] = [];
  if (lo > to) return out;

  if (s.frequency === RoutineFrequency.MENSUAL) {
    // El mismo día del mes; si el mes es más corto, el último día (31 → 30, 28…).
    const [y, m, day] = s.startDate.split('-').map(Number);
    for (let k = 0; out.length < limit; k += every) {
      const month = m - 1 + k;
      const year = y + Math.floor(month / 12);
      const mm = month % 12;
      const last = new Date(Date.UTC(year, mm + 1, 0)).getUTCDate();
      const d = ymd(Date.UTC(year, mm, Math.min(day, last)));
      if (d > to) break;
      if (d >= lo) out.push(d);
    }
    return out;
  }

  const start = ms(s.startDate);
  const weekStart = start - (isoWeekday(s.startDate) - 1) * DAY_MS;
  for (let t = ms(lo); t <= ms(to) && out.length < limit; t += DAY_MS) {
    const d = ymd(t);
    if (s.frequency === RoutineFrequency.DIARIA) {
      if (Math.round((t - start) / DAY_MS) % every === 0) out.push(d);
    } else {
      const week = Math.floor((t - weekStart) / (7 * DAY_MS));
      if (s.weekdays.includes(isoWeekday(d)) && week % every === 0) out.push(d);
    }
  }
  return out;
}

/** Próxima fecha desde `from` (incluido), buscando hasta dos años. */
export function nextOccurrence(s: Schedule, from: string): string | null {
  const to = ymd(ms(from) + 731 * DAY_MS);
  return occurrences(s, from, to, 1)[0] ?? null;
}
