import { isoWeekday, nextOccurrence, occurrences, Schedule } from './routine-schedule';

const plan = (over: Partial<Schedule>): Schedule => ({
  frequency: 'DIARIA',
  every: 1,
  weekdays: [],
  startDate: '2026-12-01',
  ...over,
});

describe('cronograma: fechas que se repiten', () => {
  it('día de la semana: 2026-12-21 es lunes y 2026-12-27 domingo', () => {
    expect(isoWeekday('2026-12-21')).toBe(1);
    expect(isoWeekday('2026-12-27')).toBe(7);
  });

  it('diaria: todos los días, nunca antes del inicio', () => {
    expect(occurrences(plan({ startDate: '2026-12-30' }), '2026-12-28', '2027-01-02')).toEqual([
      '2026-12-30',
      '2026-12-31',
      '2027-01-01',
      '2027-01-02',
    ]);
  });

  it('cada 2 días cuenta desde el inicio', () => {
    expect(occurrences(plan({ every: 2 }), '2026-12-04', '2026-12-09')).toEqual(['2026-12-05', '2026-12-07', '2026-12-09']);
  });

  it('semanal: lunes y jueves', () => {
    const s = plan({ frequency: 'SEMANAL', weekdays: [1, 4] });
    expect(occurrences(s, '2026-12-21', '2027-01-03')).toEqual(['2026-12-21', '2026-12-24', '2026-12-28', '2026-12-31']);
  });

  it('cada 2 semanas: semanas alternas desde la del inicio', () => {
    // 2026-12-02 es miércoles; su semana empieza el lunes 2026-11-30.
    const s = plan({ frequency: 'SEMANAL', every: 2, weekdays: [1, 3], startDate: '2026-12-02' });
    expect(occurrences(s, '2026-11-30', '2026-12-31')).toEqual(['2026-12-02', '2026-12-14', '2026-12-16', '2026-12-28', '2026-12-30']);
  });

  it('mensual: mismo día del mes; en meses cortos, el último día', () => {
    const s = plan({ frequency: 'MENSUAL', startDate: '2027-01-31' });
    expect(occurrences(s, '2027-01-01', '2027-05-31')).toEqual(['2027-01-31', '2027-02-28', '2027-03-31', '2027-04-30', '2027-05-31']);
  });

  it('cada 3 meses (trimestral), cruzando el año', () => {
    const s = plan({ frequency: 'MENSUAL', every: 3, startDate: '2026-11-15' });
    expect(occurrences(s, '2026-12-01', '2027-12-31')).toEqual(['2027-02-15', '2027-05-15', '2027-08-15', '2027-11-15']);
  });

  it('próxima fecha', () => {
    expect(nextOccurrence(plan({ frequency: 'SEMANAL', weekdays: [5] }), '2026-12-21')).toBe('2026-12-25');
    expect(nextOccurrence(plan({ frequency: 'MENSUAL', every: 6, startDate: '2026-12-10' }), '2026-12-11')).toBe('2027-06-10');
  });

  it('el límite corta la búsqueda', () => {
    expect(occurrences(plan({}), '2026-12-01', '2027-12-01', 3)).toHaveLength(3);
  });
});
