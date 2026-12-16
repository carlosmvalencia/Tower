import { addDays, eachDay, localDay, localDayRange } from './local-time';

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
