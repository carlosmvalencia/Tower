import { BadRequestException } from '@nestjs/common';

// Colombia es UTC-5 todo el año (sin horario de verano).
export const TZ_OFFSET_HOURS = 5;
const DAY_MS = 86_400_000;

/** Día local (AAAA-MM-DD, Colombia) al que pertenece un instante. */
export function localDay(d: Date): string {
  return new Date(d.getTime() - TZ_OFFSET_HOURS * 3_600_000).toISOString().slice(0, 10);
}

/** Rango UTC [from, to) del día local. */
export function localDayRange(dateStr: string): { from: Date; to: Date } {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr ?? '');
  if (!m) throw new BadRequestException(`Fecha inválida: ${dateStr}`);
  const from = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]), TZ_OFFSET_HOURS));
  if (localDay(from) !== dateStr) throw new BadRequestException(`Fecha inválida: ${dateStr}`);
  return { from, to: new Date(from.getTime() + DAY_MS) };
}

export function addDays(dateStr: string, days: number): string {
  return localDay(new Date(localDayRange(dateStr).from.getTime() + days * DAY_MS));
}

/**
 * Días de mora de una devolución: debe volver a bodega el mismo día (local)
 * en que se reportó. 0 si llegó, o aún puede llegar, a tiempo.
 */
export function daysLate(reportedAt: Date, until: Date): number {
  const start = (d: Date) => localDayRange(localDay(d)).from.getTime();
  return Math.max(0, Math.round((start(until) - start(reportedAt)) / DAY_MS));
}

/** Todos los días locales entre dos fechas, ambas incluidas. */
export function eachDay(from: string, to: string): string[] {
  const days: string[] = [];
  for (let d = from; d <= to; d = addDays(d, 1)) days.push(d);
  return days;
}
