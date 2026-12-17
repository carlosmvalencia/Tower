import { addDays, daysLate, eachDay, localDay, localDayRange } from './local-time';

describe('día local (Colombia, UTC-5)', () => {
  it('asigna el instante al día de la bodega, no al de UTC', () => {
    expect(localDay(new Date('2026-12-16T04:59:59Z'))).toBe('2026-12-15');
    expect(localDay(new Date('2026-12-16T05:00:00Z'))).toBe('2026-12-16');
  });

  it('el rango cubre exactamente el día local', () => {
    const { from, to } = localDayRange('2026-12-16');
    expect(from.toISOString()).toBe('2026-12-16T05:00:00.000Z');
    expect(to.toISOString()).toBe('2026-12-17T05:00:00.000Z');
  });

  it('cruza meses y años', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2027-03-01', -1)).toBe('2027-02-28');
    expect(eachDay('2026-12-30', '2027-01-02')).toEqual(['2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02']);
  });

  it.each(['2026-02-30', '2026-13-01', '16/12/2026', ''])('rechaza %p', (value) => {
    expect(() => localDayRange(value)).toThrow('Fecha inválida');
  });
});

describe('daysLate', () => {
  const at = (s: string) => new Date(s + '-05:00');
  it.each([
    ['2026-12-17T08:00', '2026-12-17T23:59', 0],
    ['2026-12-17T23:50', '2026-12-18T00:01', 1],
    ['2026-12-17T18:00', '2026-12-17T20:00', 0], // en UTC ya es otro día
    ['2026-12-30T10:00', '2027-01-02T09:00', 3],
    ['2026-12-17T10:00', '2026-12-16T10:00', 0],
  ])('reportada %s, al %s: %i', (reported, until, days) => {
    expect(daysLate(at(reported), at(until))).toBe(days);
  });
});
