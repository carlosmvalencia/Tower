import { useState } from 'react';
import { Link } from 'react-router-dom';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import clsx from 'clsx';
import { AlertTriangle, CheckCircle2, ChevronRight } from 'lucide-react';
import { api } from '../lib/api';
import { apiError } from '../lib/errors';
import {
  ENVIRONMENT_LABELS,
  RETURN_REASON_LABELS,
  type DashboardNow,
  type DashboardOverview,
  type DashboardTotals,
  type Environment,
  type SystemModule,
} from '../lib/types';
import { useCan } from '../lib/modules';
import { PageHeader } from '../components/PageHeader';
import { DailyBars } from '../components/DailyBars';

const ENVIRONMENTS: Environment[] = ['FROZEN', 'REFRIGERATED', 'DRY'];
const REFRESH_MS = 60_000;

const n = (v: number) => v.toLocaleString('es-CO');
const duration = (min: number) => (min < 60 ? `${min} min` : `${Math.floor(min / 60)} h ${String(min % 60).padStart(2, '0')}`);

/** Día de hoy ± días, en hora local (AAAA-MM-DD). */
function day(offset = 0): string {
  const d = new Date();
  d.setDate(d.getDate() + offset);
  return d.toLocaleDateString('sv-SE');
}

const PRESETS = [
  { key: 'today', label: 'Hoy', range: () => ({ from: day(), to: day() }) },
  { key: '7', label: '7 días', range: () => ({ from: day(-6), to: day() }) },
  { key: '30', label: '30 días', range: () => ({ from: day(-29), to: day() }) },
  { key: 'month', label: 'Este mes', range: () => ({ from: `${day().slice(0, 7)}-01`, to: day() }) },
];

export function DashboardPage() {
  const [preset, setPreset] = useState('7');
  const [custom, setCustom] = useState({ from: day(-6), to: day() });
  // Los atajos se calculan en cada render para que "Hoy" siga siendo hoy si la pantalla queda abierta.
  const range = PRESETS.find((p) => p.key === preset)?.range() ?? custom;
  const validRange = !!range.from && !!range.to && range.from <= range.to;

  const overview = useQuery({
    queryKey: ['dashboard', 'overview', range],
    enabled: validRange,
    placeholderData: keepPreviousData,
    refetchInterval: REFRESH_MS,
    queryFn: async () => (await api.get<DashboardOverview>('/dashboard/overview', { params: range })).data,
  });
  const now = useQuery({
    queryKey: ['dashboard', 'now'],
    refetchInterval: REFRESH_MS,
    queryFn: async () => (await api.get<DashboardNow>('/dashboard/now')).data,
  });

  return (
    <div>
      <PageHeader title="Tablero operativo" subtitle="Se actualiza solo cada minuto" />

      <section aria-label="Ahora en la bodega" className="mb-8">
        <h2 className="text-sm font-semibold text-slate-700 mb-3">Ahora en la bodega</h2>
        {now.error && <ErrorNote error={now.error} />}
        {now.data ? <NowPanel data={now.data} /> : !now.error && <p className="text-sm text-slate-500">Cargando…</p>}
      </section>

      <section aria-label="Indicadores del período">
        <div className="flex flex-wrap items-center gap-2 mb-4">
          <div className="flex rounded-md border border-slate-300 bg-white overflow-hidden">
            {PRESETS.map((p) => (
              <button
                key={p.key}
                onClick={() => {
                  setPreset(p.key);
                  setCustom(p.range());
                }}
                aria-pressed={preset === p.key}
                className={clsx(
                  'px-3 py-2 text-sm font-medium whitespace-nowrap',
                  preset === p.key ? 'bg-brand-600 text-white' : 'text-slate-700 hover:bg-slate-100',
                )}
              >
                {p.label}
              </button>
            ))}
          </div>
          <div className="flex items-center gap-2 text-sm text-slate-600">
            {(['from', 'to'] as const).map((key) => (
              <input
                key={key}
                type="date"
                aria-label={key === 'from' ? 'Desde' : 'Hasta'}
                className="input w-[145px]"
                value={range[key]}
                max={day()}
                onChange={(e) => {
                  setCustom({ ...range, [key]: e.target.value });
                  setPreset('');
                }}
              />
            ))}
          </div>
        </div>

        {!validRange && <p className="text-sm text-red-700">La fecha final debe ser igual o posterior a la inicial.</p>}
        {validRange && overview.error && <ErrorNote error={overview.error} />}
        {validRange && overview.data && !overview.error && (
          <div className={clsx('transition-opacity', overview.isPlaceholderData && 'opacity-50')}>
            <Period data={overview.data} />
          </div>
        )}
        {validRange && !overview.data && !overview.error && <p className="text-sm text-slate-500">Cargando…</p>}
      </section>
    </div>
  );
}

function ErrorNote({ error }: { error: unknown }) {
  return (
    <div role="alert" className="text-sm text-red-700 mb-3">
      {apiError(error, 'No se pudieron cargar los datos. Se reintenta en un minuto')}
    </div>
  );
}

// ---------- Período ----------

function Period({ data }: { data: DashboardOverview }) {
  const [table, setTable] = useState(false);
  const { totals: t, previous: p, days } = data;
  const series = (pick: (d: (typeof days)[number]) => number | null, detail?: (d: (typeof days)[number]) => string | undefined) =>
    days.map((d) => ({ date: d.date, value: pick(d), detail: detail?.(d) }));

  return (
    <>
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-4">
        <Tile label="Pedidos alistados" k="ordersPicked" t={t} p={p} good="up" />
        <Tile label="Proveedores y clientes recibidos" k="partiesReceived" t={t} p={p} good="up" />
        <Tile
          label="Tiempo promedio de descargue"
          k="unloadAvgMinutes"
          t={t}
          p={p}
          good="down"
          format={duration}
          note={[
            `${n(t.unloadCount)} ${t.unloadCount === 1 ? 'descargue medido' : 'descargues medidos'}`,
            t.unloadExcluded > 0 && `${n(t.unloadExcluded)} sin hora válida`,
          ]
            .filter(Boolean)
            .join(', ')}
        />
        <Tile
          label="Llegadas puntuales"
          k="punctualPct"
          t={t}
          p={p}
          good="up"
          format={(v) => `${v}%`}
          note={`${n(t.arrivals)} ${t.arrivals === 1 ? 'llegada' : 'llegadas'}, ${n(t.noShows)} no show`}
        />
        <Tile label="Kg netos recibidos (EM)" k="netKgReceived" t={t} p={p} good="up" format={(v) => n(Math.round(v))} />
        <Tile label="Cajas cross-dock recibidas" k="crossDockBoxesIn" t={t} p={p} good="up" />
        <Tile label="Cajas cross-dock despachadas" k="crossDockBoxesOut" t={t} p={p} good="up" />
        <Tile label="Devoluciones" k="returns" t={t} p={p} good="down" />
      </div>

      <div className="grid lg:grid-cols-2 gap-4 mb-4">
        <DailyBars title="Pedidos alistados por día" subtitle="Salidas (SM) confirmadas" data={series((d) => d.ordersPicked)} empty="No se confirmaron salidas en este período" />
        <DailyBars
          title="Proveedores y clientes recibidos por día"
          subtitle="Cada uno cuenta una vez al día, con cita, entrada (EM) o cross-dock"
          data={series((d) => d.partiesReceived)}
          empty="No hay recibos en este período"
        />
        <DailyBars
          title="Tiempo promedio de descargue por día"
          subtitle="Minutos entre «Llegó» y «Completar» en la cita de muelle"
          data={series(
            (d) => d.unloadAvgMinutes,
            (d) => (d.unloadCount ? `${d.unloadCount} ${d.unloadCount === 1 ? 'descargue' : 'descargues'}` : undefined),
          )}
          format={duration}
          empty="Sin mediciones: se calculan al marcar «Llegó» y luego «Completar» en las citas de recibo"
        />
        <Reasons data={data.returnsByReason} />
      </div>

      <button className="text-sm text-brand-700 underline" onClick={() => setTable((v) => !v)} aria-expanded={table}>
        {table ? 'Ocultar tabla por día' : 'Ver tabla por día'}
      </button>
      {table && <DaysTable days={days} />}

      <p className="text-xs text-slate-500 mt-4 max-w-3xl">
        Puntual: llegó máximo {data.punctualMinutes} minutos después de la hora de la cita. Para el tiempo de descargue no se
        cuentan las citas completadas sin marcar «Llegó» ni las de más de 12 horas. La comparación es contra los{' '}
        {days.length === 1 ? 'datos del día anterior' : `${days.length} días anteriores`}.
      </p>
    </>
  );
}

interface TileProps {
  label: string;
  k: keyof DashboardTotals;
  t: DashboardTotals;
  p: DashboardTotals;
  good: 'up' | 'down';
  format?: (v: number) => string;
  note?: string;
}

function Tile({ label, k, t, p, good, format = n, note }: TileProps) {
  const value = t[k];
  const before = p[k];
  const diff = value != null && before != null ? value - before : null;
  const improved = diff != null && diff !== 0 && (diff > 0) === (good === 'up');
  return (
    <div className="card p-4">
      <div className="text-xs text-slate-600">{label}</div>
      <div className="text-2xl font-semibold text-slate-900 mt-1">{value == null ? '—' : format(value)}</div>
      {before != null && value != null && (
        <div className={clsx('text-xs mt-1', diff === 0 ? 'text-slate-500' : improved ? 'text-green-700' : 'text-red-700')}>
          {diff === 0 ? 'Igual que antes' : `${diff! > 0 ? '▲' : '▼'} antes ${format(before)}`}
        </div>
      )}
      {note && <div className="text-xs text-slate-500 mt-1">{note}</div>}
    </div>
  );
}

function Reasons({ data }: { data: DashboardOverview['returnsByReason'] }) {
  const max = Math.max(...data.map((d) => d.count), 1);
  return (
    <figure className="card p-4 min-w-0">
      <figcaption className="font-semibold text-sm text-slate-900 mb-4">Devoluciones por motivo</figcaption>
      {data.length === 0 ? (
        <div className="flex items-center justify-center text-sm text-slate-500 h-40">No hubo devoluciones en este período</div>
      ) : (
        <ul className="space-y-2.5">
          {data.map((d) => (
            <li key={d.reason} className="grid grid-cols-[130px_1fr] items-center gap-2 text-sm">
              <span className="text-slate-700">{RETURN_REASON_LABELS[d.reason]}</span>
              <span className="flex items-center gap-2">
                <span className="h-4 rounded-r bg-brand-600" style={{ width: `${(d.count / max) * 85}%` }} />
                <span className="text-slate-900 font-medium">{n(d.count)}</span>
              </span>
            </li>
          ))}
        </ul>
      )}
    </figure>
  );
}

function DaysTable({ days }: { days: DashboardOverview['days'] }) {
  const columns: [string, (d: (typeof days)[number]) => string][] = [
    ['Pedidos alistados', (d) => n(d.ordersPicked)],
    ['Recibidos', (d) => n(d.partiesReceived)],
    ['Descargue prom.', (d) => (d.unloadAvgMinutes == null ? '—' : duration(d.unloadAvgMinutes))],
    ['No show', (d) => n(d.noShows)],
    ['Kg netos EM', (d) => n(d.netKgReceived)],
    ['Cajas CD entran', (d) => n(d.crossDockBoxesIn)],
    ['Cajas CD salen', (d) => n(d.crossDockBoxesOut)],
    ['Devoluciones', (d) => n(d.returns)],
  ];
  return (
    <div className="card overflow-x-auto mt-3">
      <table className="w-full text-sm tabular-nums">
        <thead className="bg-slate-50 text-xs text-slate-600">
          <tr>
            <th className="px-3 py-2 text-left font-medium">Fecha</th>
            {columns.map(([label]) => (
              <th key={label} className="px-3 py-2 text-right font-medium whitespace-nowrap">{label}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {[...days].reverse().map((d) => (
            <tr key={d.date} className="border-t border-slate-100">
              <td className="px-3 py-1.5 whitespace-nowrap">
                {new Date(`${d.date}T00:00:00Z`).toLocaleDateString('es-CO', {
                  timeZone: 'UTC',
                  weekday: 'short',
                  day: 'numeric',
                  month: 'short',
                })}
              </td>
              {columns.map(([label, value]) => (
                <td key={label} className="px-3 py-1.5 text-right">{value(d)}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

// ---------- Ahora ----------

interface ModuleLinkProps {
  module: SystemModule;
  to: string;
  className: string;
  children: React.ReactNode;
}

/** Enlace al módulo, o solo el texto si el usuario no lo tiene habilitado. */
function ModuleLink({ module, to, className, children }: ModuleLinkProps) {
  const can = useCan();
  return can(module) ? (
    <Link to={to} className={clsx(className, 'hover:underline')}>{children}</Link>
  ) : (
    <div className={className}>{children}</div>
  );
}

function NowPanel({ data }: { data: DashboardNow }) {
  const can = useCan();
  const { appointments: a, crossDock, returns, expiry, forklifts } = data;
  const unchecked = forklifts.filter((f) => !f.check);
  const unfit = forklifts.filter((f) => f.check?.status === 'NO_APTO');

  const pending: { module: SystemModule; to: string; text: string; alert: boolean }[] = [
    {
      module: 'RETURNS' as const,
      to: '/returns',
      alert: (returns.late ?? 0) > 0,
      text: returns.expected
        ? `${n(returns.expected)} ${plural(returns.expected, 'devolución', 'devoluciones')} en camino desde Sandor` +
          (returns.late ? `, ${n(returns.late)} en mora` : '')
        : '',
    },
    { module: 'RETURNS' as const, to: '/returns', alert: false, text: returns.toRedispatch ? `${n(returns.toRedispatch)} ${plural(returns.toRedispatch, 'devolución lista', 'devoluciones listas')} para redespacho` : '' },
    { module: 'INVENTORY' as const, to: '/inventory', alert: true, text: expiry.expired > 0 ? `${n(expiry.expired)} ${plural(expiry.expired, 'lote vencido', 'lotes vencidos')} con existencias` : '' },
    { module: 'INVENTORY' as const, to: '/inventory', alert: false, text: expiry.soon > 0 ? `${n(expiry.soon)} ${plural(expiry.soon, 'lote vence', 'lotes vencen')} en los próximos 30 días` : '' },
    {
      module: 'RETURNS' as const,
      to: '/returns',
      alert: returns.olderThan7Days > 0,
      text:
        returns.open > 0
          ? `${n(returns.open)} ${plural(returns.open, 'devolución', 'devoluciones')} sin cerrar` +
            (returns.olderThan7Days > 0 ? `, ${n(returns.olderThan7Days)} con más de 7 días` : '')
          : '',
    },
    { module: 'CROSSDOCK' as const, to: '/crossdock', alert: false, text: crossDock.open > 0 ? `${n(crossDock.boxesPending)} cajas cross-dock por despachar en ${n(crossDock.open)} ${plural(crossDock.open, 'descargue', 'descargues')}` : '' },
    { module: 'CROSSDOCK' as const, to: '/crossdock?filtro=sin-reporte', alert: true, text: crossDock.withoutReport ? `${n(crossDock.withoutReport)} cross-dock sin el reporte PDF para el cliente` : '' },
    {
      module: 'FORKLIFT_TASKS' as const,
      to: '/forklift-tasks',
      alert: (data.forkliftTasks?.urgent ?? 0) > 0,
      text: data.forkliftTasks?.pending
        ? `${n(data.forkliftTasks.pending)} ${plural(data.forkliftTasks.pending, 'tarea', 'tareas')} de montacargas pendientes` +
          (data.forkliftTasks.urgent ? `, ${n(data.forkliftTasks.urgent)} ${plural(data.forkliftTasks.urgent, 'urgente', 'urgentes')}` : '')
        : '',
    },
    ...unfit.map((f) => ({ module: 'MAINTENANCE' as const, to: `/maintenance/checks/${f.check!.id}`, alert: true, text: `${f.name}: NO APTO en el chequeo de hoy` })),
    { module: 'MAINTENANCE' as const, to: '/maintenance/checks/new', alert: true, text: unchecked.length > 0 ? `Sin chequeo preoperativo hoy: ${unchecked.map((f) => f.name).join(', ')}` : '' },
    { module: 'MAINTENANCE' as const, to: '/maintenance/schedule', alert: true, text: data.routines?.overdue ? `${n(data.routines.overdue)} ${plural(data.routines.overdue, 'tarea atrasada', 'tareas atrasadas')} de aseo o preventivo` : '' },
    { module: 'MAINTENANCE' as const, to: '/maintenance/schedule', alert: false, text: data.routines?.dueToday ? `${n(data.routines.dueToday)} ${plural(data.routines.dueToday, 'tarea', 'tareas')} de aseo o preventivo para hoy` : '' },
    { module: 'MAINTENANCE' as const, to: '/maintenance', alert: true, text: data.maintenanceOverdue > 0 ? `${n(data.maintenanceOverdue)} ${plural(data.maintenanceOverdue, 'mantenimiento vencido', 'mantenimientos vencidos')}` : '' },
  ].filter((i) => i.text);

  return (
    <div className="grid lg:grid-cols-3 gap-4">
      <div className="card p-4">
        <ModuleLink module="STORAGE" to="/storage/occupancy" className="font-semibold text-sm text-slate-900">
          Ocupación de bodegas
        </ModuleLink>
        <ul className="mt-3 space-y-3">
          {ENVIRONMENTS.map((env) => {
            const o = data.occupancy[env];
            const pct = o.pct ?? 0;
            const tone = o.available < 0 ? 'over' : pct >= 90 ? 'warn' : 'ok';
            return (
              <li key={env}>
                <div className="flex justify-between text-sm">
                  <span className="text-slate-700">{ENVIRONMENT_LABELS[env]}</span>
                  <span className="text-slate-900">
                    <strong className="font-semibold">{Math.round(pct)}%</strong>
                    <span className="text-slate-500"> · {n(o.occupied)} de {n(o.capacity)}</span>
                  </span>
                </div>
                <div className={clsx('h-2 rounded-full mt-1 overflow-hidden', { ok: 'bg-brand-100', warn: 'bg-amber-100', over: 'bg-red-100' }[tone])}>
                  <div
                    className={clsx('h-full rounded-full', { ok: 'bg-brand-600', warn: 'bg-amber-500', over: 'bg-red-600' }[tone])}
                    style={{ width: `${Math.min(Math.max(pct, 0), 100)}%` }}
                  />
                </div>
                {tone === 'over' && <div className="text-xs text-red-700 mt-1">Sobrecupo de {n(-o.available)} posiciones</div>}
              </li>
            );
          })}
        </ul>
      </div>

      <div className="card p-4">
        <ModuleLink module="APPOINTMENTS" to="/appointments" className="font-semibold text-sm text-slate-900">
          Citas de hoy
        </ModuleLink>
        <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-3">
          {(
            [
              ['Por llegar', a.scheduled],
              ['En muelle', a.atDock],
              ['Completadas', a.completed],
              ['No show', a.noShow],
            ] as const
          ).map(([label, value]) => (
            <div key={label}>
              <dd className="text-2xl font-semibold text-slate-900">{n(value)}</dd>
              <dt className="text-xs text-slate-600">{label}</dt>
            </div>
          ))}
        </dl>
      </div>

      <div className="card p-4">
        <div className="font-semibold text-sm text-slate-900">Pendientes</div>
        {pending.length === 0 ? (
          <p className="mt-3 text-sm text-slate-600 flex items-center gap-2">
            <CheckCircle2 size={16} className="text-green-700 shrink-0" /> Nada pendiente
          </p>
        ) : (
          <ul className="mt-2 -mx-2">
            {pending.map((item) => (
              <li key={item.text}>
                <ModuleLink
                  module={item.module}
                  to={item.to}
                  className="flex items-center gap-2 px-2 py-1.5 rounded text-sm text-slate-700"
                >
                  {item.alert ? (
                    <AlertTriangle size={15} className="text-red-600 shrink-0" aria-label="Atención" />
                  ) : (
                    <span className="w-[15px] shrink-0 flex justify-center" aria-hidden>
                      <span className="w-1.5 h-1.5 rounded-full bg-slate-400" />
                    </span>
                  )}
                  <span className="flex-1">{item.text}</span>
                  {can(item.module) && <ChevronRight size={15} className="text-slate-400 shrink-0" />}
                </ModuleLink>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

function plural(count: number, one: string, many: string): string {
  return count === 1 ? one : many;
}
