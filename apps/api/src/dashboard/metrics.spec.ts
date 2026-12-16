import { dailyMetrics, MetricsInput, normalizeName, totals } from './metrics';

const DAY = '2026-12-15';
/** Instante a una hora local de la bodega. */
const at = (hhmm: string, day = DAY) => new Date(`${day}T${hhmm}:00-05:00`);

const empty: MetricsInput = {
  dispatches: [],
  appointments: [],
  receipts: [],
  crossDocks: [],
  crossDockExits: [],
  returns: [],
};
type Cita = MetricsInput['appointments'][number];
const cita = (over: Partial<Cita> = {}): Cita => ({
  status: 'COMPLETADA',
  startAt: at('09:00'),
  arrivedAt: at('09:05'),
  departedAt: at('10:05'),
  partyName: 'Cárnicos del Valle',
  customer: null,
  ...over,
});
const run = (over: Partial<MetricsInput>, days = [DAY]) => dailyMetrics(days, { ...empty, ...over });

describe('tiempo de descargue', () => {
  it('promedia salida menos llegada', () => {
    const t = totals(run({ appointments: [cita(), cita({ departedAt: at('09:35') })] }));
    expect(t.unloadAvgMinutes).toBe(45);
    expect(t.unloadCount).toBe(2);
  });

  it('descarta las citas completadas sin marcar llegada y las cerradas muchas horas después', () => {
    const sinLlegada = cita({ arrivedAt: at('10:05'), departedAt: at('10:05') });
    const olvidada = cita({ arrivedAt: at('09:00', '2026-12-14'), departedAt: at('09:00') });
    const t = totals(run({ appointments: [cita(), sinLlegada, olvidada] }));
    expect(t.unloadAvgMinutes).toBe(60);
    expect(t.unloadExcluded).toBe(2);
  });

  it('sin mediciones no inventa un cero', () => {
    expect(totals(run({})).unloadAvgMinutes).toBeNull();
    expect(totals(run({})).punctualPct).toBeNull();
  });

  it('el promedio del período pondera por descargue, no por día', () => {
    const rows = run(
      {
        appointments: [
          cita({ arrivedAt: at('09:00'), departedAt: at('09:30') }),
          cita({ arrivedAt: at('09:00'), departedAt: at('09:30') }),
          cita({ arrivedAt: at('09:00', '2026-12-16'), departedAt: at('11:00', '2026-12-16') }),
        ],
      },
      [DAY, '2026-12-16'],
    );
    expect(totals(rows).unloadAvgMinutes).toBe(60);
  });
});

describe('proveedores y clientes recibidos', () => {
  it('cuenta una vez por día al mismo proveedor', () => {
    const [d] = run({ appointments: [cita(), cita({ partyName: 'carnicos  del valle' })] });
    expect(d.partiesReceived).toBe(1);
  });

  it('no duplica la visita que tiene cita y además entrada o descargue', () => {
    const gc = { name: 'Gran Colombia' };
    const [d] = run({
      appointments: [cita({ customer: gc })],
      receipts: [{ receivedAt: at('10:00'), confirmed: true, netKg: 75.5, customer: gc }],
      crossDocks: [{ arrivedAt: at('11:00'), boxesIn: 40, customer: { name: 'Del Alba' } }],
    });
    expect(d.partiesReceived).toBe(2); // Cárnicos (por Gran Colombia) y Del Alba
    expect(d.netKgReceived).toBe(75.5);
    expect(d.crossDockBoxesIn).toBe(40);
  });

  it('cuenta recibos sin cita', () => {
    const [d] = run({
      receipts: [{ receivedAt: at('23:30'), confirmed: false, netKg: 10, customer: { name: 'Gran Colombia' } }],
    });
    expect(d.partiesReceived).toBe(1);
    expect(d.netKgReceived).toBe(0); // en registro: aún no suma kilos
  });

  it('no cuenta citas sin llegada, canceladas ni no show', () => {
    const [d] = run({
      appointments: [
        cita({ status: 'PROGRAMADA', arrivedAt: null, departedAt: null }),
        cita({ status: 'CANCELADA', departedAt: null }),
        cita({ status: 'NO_SHOW', arrivedAt: null, departedAt: null }),
      ],
    });
    expect(d.partiesReceived).toBe(0);
    expect(d.noShows).toBe(1);
  });
});

it('puntualidad: 15 minutos de margen y solo llegadas con hora real', () => {
  const t = totals(
    run({
      appointments: [
        cita({ arrivedAt: at('09:15') }),
        cita({ arrivedAt: at('09:16') }),
        cita({ arrivedAt: at('08:30') }),
        cita({ arrivedAt: at('12:00'), departedAt: at('12:00') }),
      ],
    }),
  );
  expect([t.punctual, t.arrivals, t.punctualPct]).toEqual([2, 3, 67]);
});

it('pedidos alistados: por día local de confirmación e ignorando lo que está fuera del rango', () => {
  const rows = run(
    {
      dispatches: [
        { confirmedAt: at('23:59') },
        { confirmedAt: at('00:00', '2026-12-16') },
        { confirmedAt: at('12:00', '2026-12-20') },
        { confirmedAt: null },
      ],
    },
    [DAY, '2026-12-16'],
  );
  expect(rows.map((r) => r.ordersPicked)).toEqual([1, 1]);
});

it('normaliza nombres', () => {
  expect(normalizeName('Cárnicos del Valle S.A.S.')).toBe(normalizeName('carnicos del  valle SAS'));
});
