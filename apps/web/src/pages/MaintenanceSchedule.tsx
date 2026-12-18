import { useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useForm, useWatch } from 'react-hook-form';
import clsx from 'clsx';
import { AlertTriangle, ChevronLeft, ChevronRight, Plus } from 'lucide-react';
import { api } from '../lib/api';
import { useAuthStore } from '../lib/auth-store';
import { apiError } from '../lib/errors';
import {
  ASSET_CATEGORY_LABELS,
  ROUTINE_KIND_LABELS,
  ROUTINE_TASK_STATUS_LABELS,
  type AssetRef,
  type Photo,
  type RoutineFrequency,
  type RoutineKind,
  type RoutinePlan,
  type RoutineTask,
} from '../lib/types';
import { MaintTabs } from '../components/MaintTabs';
import { Modal } from '../components/Modal';
import { PageHeader } from '../components/PageHeader';
import { PhotoGallery } from '../components/PhotoGallery';
import { fmtMoney } from '../components/StorageTabs';

type Tab = 'mine' | 'week' | 'plans';
interface Person {
  id: string;
  fullName: string;
}

const WEEKDAYS: [number, string, string][] = [
  [1, 'L', 'lunes'],
  [2, 'M', 'martes'],
  [3, 'X', 'miércoles'],
  [4, 'J', 'jueves'],
  [5, 'V', 'viernes'],
  [6, 'S', 'sábado'],
  [7, 'D', 'domingo'],
];
const AREAS = ['Cuarto congelado', 'Cuarto refrigerado', 'Bodega seco', 'Muelles', 'Patio de maniobras', 'Oficinas', 'Baños', 'Zona de alistamiento'];

/** Día local de hoy (AAAA-MM-DD). */
const today = () => new Date().toLocaleDateString('sv-SE');
const parse = (d: string) => new Date(`${d}T12:00:00`);
const shift = (d: string, days: number) => {
  const x = parse(d);
  x.setDate(x.getDate() + days);
  return x.toLocaleDateString('sv-SE');
};
const monday = (d: string) => shift(d, -((parse(d).getDay() + 6) % 7));
const dayLabel = (d: string) => parse(d).toLocaleDateString('es-CO', { weekday: 'long', day: 'numeric', month: 'short' });
const shortDay = (d: string) => parse(d).toLocaleDateString('es-CO', { day: 'numeric', month: 'short' });
const time = (iso: string) => new Date(iso).toLocaleString('es-CO', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });

function listJoin(items: string[]): string {
  return items.length <= 1 ? items.join('') : `${items.slice(0, -1).join(', ')} y ${items[items.length - 1]}`;
}

/** "Cada semana: lunes y jueves", "Cada 3 meses, el día 15"… */
export function frequencyText(p: Pick<RoutinePlan, 'frequency' | 'every' | 'weekdays' | 'startDate'>): string {
  if (p.frequency === 'DIARIA') return p.every === 1 ? 'Todos los días' : `Cada ${p.every} días`;
  if (p.frequency === 'SEMANAL') {
    const days = listJoin(WEEKDAYS.filter(([n]) => p.weekdays.includes(n)).map(([, , name]) => name));
    return `${p.every === 1 ? 'Cada semana' : `Cada ${p.every} semanas`}: ${days}`;
  }
  const day = Number(p.startDate.slice(8));
  return `${p.every === 1 ? 'Cada mes' : `Cada ${p.every} meses`}, el día ${day}`;
}

function dueText(t: RoutineTask): string {
  const now = today();
  if (t.dueDate === now) return 'Hoy';
  if (t.dueDate < now) return `Atrasada desde el ${shortDay(t.dueDate)}`;
  return `Para el ${dayLabel(t.dueDate)}`;
}

const STATUS_BADGE: Record<RoutineTask['status'], string> = {
  PENDIENTE: 'badge-yellow',
  HECHA: 'badge-green',
  NO_REALIZADA: 'badge-gray',
};

export function MaintenanceSchedulePage() {
  const user = useAuthStore((s) => s.user);
  const isSupervisor = user?.role === 'ADMIN' || user?.role === 'SUPERVISOR';
  const [tab, setTab] = useState<Tab>(isSupervisor ? 'week' : 'mine');
  const [editing, setEditing] = useState<RoutinePlan | 'new' | null>(null);
  const [opened, setOpened] = useState<RoutineTask | null>(null);

  const tabs: [Tab, string][] = [
    ['mine', 'Mis tareas'],
    ['week', 'Semana'],
    ['plans', 'Planes'],
  ];

  return (
    <div className="max-w-4xl">
      <PageHeader
        title="Mantenimiento"
        subtitle="Cronograma de aseo y preventivos del CEDI"
        actions={
          isSupervisor && (
            <button className="btn-primary whitespace-nowrap" onClick={() => setEditing('new')}>
              <Plus size={16} className="mr-1" /> Nuevo plan
            </button>
          )
        }
      />
      <MaintTabs />

      <div className="flex rounded-md border border-slate-300 bg-white overflow-hidden w-fit mb-4">
        {tabs.map(([key, label]) => (
          <button
            key={key}
            aria-pressed={tab === key}
            onClick={() => setTab(key)}
            className={clsx(
              'px-3 py-2 text-sm font-medium whitespace-nowrap',
              tab === key ? 'bg-brand-600 text-white' : 'text-slate-700 hover:bg-slate-100',
            )}
          >
            {label}
          </button>
        ))}
      </div>

      {tab === 'mine' && <MyTasks onOpen={setOpened} />}
      {tab === 'week' && <Week onOpen={setOpened} />}
      {tab === 'plans' && <Plans onEdit={setEditing} />}

      {editing && <PlanFormModal plan={editing === 'new' ? null : editing} onClose={() => setEditing(null)} />}
      {opened && <TaskModal taskId={opened.id} onClose={() => setOpened(null)} />}
    </div>
  );
}

// ---------- Mis tareas ----------

function MyTasks({ onOpen }: { onOpen: (t: RoutineTask) => void }) {
  const { data, error, isLoading } = useQuery({
    queryKey: ['routines', 'tasks', 'mine'],
    queryFn: async () => (await api.get<RoutineTask[]>('/routines/tasks', { params: { scope: 'mine' } })).data,
  });
  return (
    <div className="space-y-3">
      {error && <div role="alert" className="text-sm text-red-700">{apiError(error, 'No se pudieron cargar las tareas')}</div>}
      {isLoading && <div className="text-slate-500 text-sm">Cargando…</div>}
      {data?.map((t) => <TaskCard key={t.id} task={t} onOpen={onOpen} showDue />)}
      {data?.length === 0 && <div className="text-center text-slate-500 py-10">No tienes tareas de aseo ni de mantenimiento para hoy</div>}
    </div>
  );
}

function TaskCard({ task: t, onOpen, showDue }: { task: RoutineTask; onOpen: (t: RoutineTask) => void; showDue?: boolean }) {
  const late = t.status === 'PENDIENTE' && t.dueDate < today();
  return (
    <button
      type="button"
      onClick={() => onOpen(t)}
      className={clsx('card block w-full text-left p-4 hover:border-brand-400', late && 'border-l-4 border-l-red-600')}
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="font-semibold text-slate-900">{t.plan.name}</div>
        <div className="flex flex-wrap gap-1">
          <span className={t.plan.kind === 'ASEO' ? 'badge-cyan' : 'badge-blue'}>{ROUTINE_KIND_LABELS[t.plan.kind]}</span>
          {late ? <span className="badge-red">Atrasada</span> : <span className={STATUS_BADGE[t.status]}>{ROUTINE_TASK_STATUS_LABELS[t.status]}</span>}
        </div>
      </div>
      <div className="text-sm text-slate-700 mt-1">
        {[t.plan.area, t.plan.asset?.name].filter(Boolean).join(' · ')}
      </div>
      <div className="text-xs text-slate-500 mt-1">
        {[
          showDue && dueText(t),
          `Responsable: ${t.responsible.fullName}`,
          t.team.length > 0 && `Equipo: ${t.team.join(', ')}`,
          t._count.photos > 0 && `${t._count.photos} ${t._count.photos === 1 ? 'foto' : 'fotos'}`,
        ]
          .filter(Boolean)
          .join(' · ')}
      </div>
      {t.status === 'HECHA' && t.doneAt && (
        <div className="text-sm text-green-800 mt-1">Hecha por {t.doneBy} · {time(t.doneAt)}</div>
      )}
      {t.status === 'NO_REALIZADA' && <div className="text-sm text-slate-600 mt-1">No se hizo: {t.skipReason}</div>}
    </button>
  );
}

// ---------- Semana ----------

function Week({ onOpen }: { onOpen: (t: RoutineTask) => void }) {
  const [start, setStart] = useState(() => monday(today()));
  const end = shift(start, 6);
  const days = useMemo(() => Array.from({ length: 7 }, (_, i) => shift(start, i)), [start]);

  const week = useQuery({
    queryKey: ['routines', 'tasks', 'range', start],
    queryFn: async () => (await api.get<RoutineTask[]>('/routines/tasks', { params: { scope: 'range', from: start, to: end } })).data,
  });
  const overdue = useQuery({
    queryKey: ['routines', 'tasks', 'overdue'],
    queryFn: async () => (await api.get<RoutineTask[]>('/routines/tasks', { params: { scope: 'overdue' } })).data,
  });
  // Las atrasadas de la semana ya salen en su día.
  const olderOverdue = overdue.data?.filter((t) => t.dueDate < start) ?? [];

  return (
    <div>
      <div className="flex flex-wrap items-center gap-2 mb-4">
        <button className="btn-secondary px-2" aria-label="Semana anterior" onClick={() => setStart(shift(start, -7))}>
          <ChevronLeft size={18} />
        </button>
        <div className="text-sm font-medium text-slate-800 min-w-[170px] text-center">
          {shortDay(start)} – {shortDay(end)}
        </div>
        <button className="btn-secondary px-2" aria-label="Semana siguiente" onClick={() => setStart(shift(start, 7))}>
          <ChevronRight size={18} />
        </button>
        {start !== monday(today()) && (
          <button className="btn-secondary" onClick={() => setStart(monday(today()))}>
            Esta semana
          </button>
        )}
      </div>

      {olderOverdue.length > 0 && (
        <div className="mb-5">
          <div className="flex items-center gap-2 text-sm font-semibold text-red-800 mb-2">
            <AlertTriangle size={16} /> {olderOverdue.length} {olderOverdue.length === 1 ? 'tarea atrasada' : 'tareas atrasadas'} de semanas anteriores
          </div>
          <div className="space-y-2">
            {olderOverdue.map((t) => <TaskCard key={t.id} task={t} onOpen={onOpen} showDue />)}
          </div>
        </div>
      )}

      {week.error && <div role="alert" className="text-sm text-red-700">{apiError(week.error, 'No se pudo cargar el cronograma')}</div>}
      {week.isLoading && <div className="text-slate-500 text-sm">Cargando…</div>}
      {week.data && (
        <div className="space-y-5">
          {days.map((d) => {
            const tasks = week.data.filter((t) => t.dueDate === d);
            return (
              <section key={d}>
                <h3 className={clsx('text-sm font-semibold first-letter:uppercase mb-2', d === today() ? 'text-brand-700' : 'text-slate-700')}>
                  {dayLabel(d)}
                  {d === today() && ' · hoy'}
                </h3>
                {tasks.length === 0 ? (
                  <div className="text-xs text-slate-400 pl-1">Sin tareas</div>
                ) : (
                  <div className="space-y-2">{tasks.map((t) => <TaskCard key={t.id} task={t} onOpen={onOpen} />)}</div>
                )}
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}

// ---------- Planes ----------

function Plans({ onEdit }: { onEdit: (p: RoutinePlan) => void }) {
  const user = useAuthStore((s) => s.user);
  const isSupervisor = user?.role === 'ADMIN' || user?.role === 'SUPERVISOR';
  const isAdmin = user?.role === 'ADMIN';
  const queryClient = useQueryClient();
  const { data, error, isLoading } = useQuery({
    queryKey: ['routines', 'plans'],
    queryFn: async () => (await api.get<RoutinePlan[]>('/routines/plans')).data,
  });
  const remove = useMutation({
    mutationFn: async (p: RoutinePlan) => api.delete(`/routines/plans/${p.id}`),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['routines'] }),
  });

  return (
    <div className="space-y-3">
      {error && <div role="alert" className="text-sm text-red-700">{apiError(error, 'No se pudieron cargar los planes')}</div>}
      {remove.error && (
        <div role="alert" className="rounded-md bg-red-50 border border-red-200 text-red-800 text-sm p-3">
          {apiError(remove.error, 'No se pudo eliminar el plan')}
        </div>
      )}
      {isLoading && <div className="text-slate-500 text-sm">Cargando…</div>}
      {data?.map((p) => (
        <div key={p.id} className={clsx('card p-4', !p.isActive && 'opacity-60')}>
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="font-semibold text-slate-900">
              <span className="font-mono text-sm text-slate-500 mr-2">{p.code}</span>
              {p.name}
            </div>
            <div className="flex flex-wrap gap-1">
              <span className={p.kind === 'ASEO' ? 'badge-cyan' : 'badge-blue'}>{ROUTINE_KIND_LABELS[p.kind]}</span>
              {!p.isActive && <span className="badge-gray">Inactivo</span>}
              {(p.overdue ?? 0) > 0 && <span className="badge-red">{p.overdue} atrasada{p.overdue === 1 ? '' : 's'}</span>}
            </div>
          </div>
          <div className="text-sm text-slate-700 mt-1">
            {[p.area, p.asset && `${p.asset.name} (${ASSET_CATEGORY_LABELS[p.asset.category]})`, frequencyText(p)].filter(Boolean).join(' · ')}
          </div>
          <div className="text-xs text-slate-500 mt-1">
            {[
              `Responsable: ${p.responsible.fullName}`,
              p.team.length > 0 && `Equipo: ${p.team.join(', ')}`,
              p.nextDate && `Próxima: ${dayLabel(p.nextDate)}`,
            ]
              .filter(Boolean)
              .join(' · ')}
          </div>
          {p.instructions && <div className="text-sm text-slate-600 mt-1 whitespace-pre-line">{p.instructions}</div>}
          {isSupervisor && (
            <div className="flex flex-wrap gap-2 mt-3">
              <button className="btn-secondary" onClick={() => onEdit(p)}>
                Editar
              </button>
              {isAdmin && (
                <button
                  className="btn-secondary text-red-700"
                  disabled={remove.isPending}
                  onClick={() => {
                    if (window.confirm(`¿Eliminar el plan ${p.code}? Se borran también sus fechas pendientes.`)) remove.mutate(p);
                  }}
                >
                  Eliminar
                </button>
              )}
            </div>
          )}
        </div>
      ))}
      {data?.length === 0 && (
        <div className="text-center text-slate-500 py-10">
          Aún no hay planes. Crea uno por cada tarea que se repite: aseo de cada cuarto, preventivo de cada equipo…
        </div>
      )}
    </div>
  );
}

// ---------- Crear / editar plan ----------

interface PlanForm {
  kind: RoutineKind;
  name: string;
  area: string;
  assetId: string;
  frequency: RoutineFrequency;
  every: string;
  weekdays: number[];
  startDate: string;
  responsibleId: string;
  team: string;
  instructions: string;
  isActive: boolean;
}

const splitNames = (s: string) => s.split(',').map((x) => x.trim()).filter(Boolean);

function PlanFormModal({ plan, onClose }: { plan: RoutinePlan | null; onClose: () => void }) {
  const queryClient = useQueryClient();
  const { register, handleSubmit, control, setValue, getValues, formState } = useForm<PlanForm>({
    defaultValues: plan
      ? {
          kind: plan.kind,
          name: plan.name,
          area: plan.area,
          assetId: plan.assetId ?? '',
          frequency: plan.frequency,
          every: String(plan.every),
          weekdays: plan.weekdays,
          startDate: plan.startDate,
          responsibleId: plan.responsibleId,
          team: plan.team.join(', '),
          instructions: plan.instructions ?? '',
          isActive: plan.isActive,
        }
      : {
          kind: 'ASEO',
          name: '',
          area: '',
          assetId: '',
          frequency: 'SEMANAL',
          every: '1',
          weekdays: [],
          startDate: today(),
          responsibleId: '',
          team: '',
          instructions: '',
          isActive: true,
        },
  });
  const [kind, frequency, weekdays, every] = useWatch({ control, name: ['kind', 'frequency', 'weekdays', 'every'] });
  const { errors } = formState;

  const people = useQuery({
    queryKey: ['routines', 'people'],
    queryFn: async () => (await api.get<Person[]>('/routines/people')).data,
  });
  const assets = useQuery({
    queryKey: ['assets', 'options'],
    queryFn: async () => (await api.get<AssetRef[]>('/maintenance/assets/options')).data,
  });
  // Los <select> se pintan antes de tener opciones: al llegar, se vuelve a fijar el valor.
  useEffect(() => {
    if (people.data) setValue('responsibleId', getValues('responsibleId'));
    if (assets.data) setValue('assetId', getValues('assetId'));
  }, [people.data, assets.data, setValue, getValues]);

  const save = useMutation({
    mutationFn: async (v: PlanForm) => {
      const body = {
        kind: v.kind,
        name: v.name.trim(),
        area: v.area.trim(),
        assetId: v.assetId || null,
        frequency: v.frequency,
        every: Number(v.every) || 1,
        weekdays: v.frequency === 'SEMANAL' ? v.weekdays : [],
        startDate: v.startDate,
        responsibleId: v.responsibleId,
        team: splitNames(v.team),
        instructions: v.instructions.trim() || null,
        ...(plan ? { isActive: v.isActive } : {}),
      };
      if (plan) return api.patch(`/routines/plans/${plan.id}`, body);
      return api.post('/routines/plans', Object.fromEntries(Object.entries(body).filter(([, x]) => x !== null)));
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['routines'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      onClose();
    },
  });

  const toggleDay = (n: number) => {
    const current = getValues('weekdays');
    setValue('weekdays', current.includes(n) ? current.filter((d) => d !== n) : [...current, n].sort());
  };
  const unit = frequency === 'DIARIA' ? 'días' : frequency === 'SEMANAL' ? 'semanas' : 'meses';
  const required = { required: 'Requerido', validate: (v: string) => !!v.trim() || 'Requerido' };
  const err = (name: keyof PlanForm) => errors[name] && <p className="text-xs text-red-600 mt-1">{errors[name]?.message as string}</p>;
  const weekdaysMissing = frequency === 'SEMANAL' && weekdays.length === 0;

  return (
    <Modal open title={plan ? `Editar ${plan.code}` : 'Nuevo plan del cronograma'} onClose={onClose} size="lg">
      <form
        onSubmit={handleSubmit((v) => {
          if (!weekdaysMissing) save.mutate(v);
        })}
        className="space-y-4"
        noValidate
      >
        <div>
          <div className="label">Tipo *</div>
          <div className="grid grid-cols-2 gap-2">
            {(['ASEO', 'PREVENTIVO'] as RoutineKind[]).map((k) => (
              <button
                key={k}
                type="button"
                aria-pressed={kind === k}
                onClick={() => setValue('kind', k)}
                className={clsx(
                  'rounded-md border px-2 py-3 text-sm font-medium',
                  kind === k ? 'border-brand-600 bg-brand-50 text-brand-800' : 'border-slate-300 text-slate-700',
                )}
              >
                {k === 'ASEO' ? 'Aseo' : 'Mantenimiento preventivo'}
              </button>
            ))}
          </div>
        </div>

        <div className="grid sm:grid-cols-2 gap-4">
          <div>
            <label className="label" htmlFor="rp-name">Nombre *</label>
            <input
              id="rp-name"
              className="input"
              maxLength={80}
              placeholder={kind === 'ASEO' ? 'Ej: Aseo de pisos y cortinas' : 'Ej: Revisión del evaporador'}
              {...register('name', required)}
            />
            {err('name')}
          </div>
          <div>
            <label className="label" htmlFor="rp-area">Área *</label>
            <input id="rp-area" className="input" list="rp-areas" maxLength={60} placeholder="Ej: Cuarto congelado" {...register('area', required)} />
            <datalist id="rp-areas">
              {AREAS.map((a) => <option key={a} value={a} />)}
            </datalist>
            {err('area')}
          </div>
        </div>

        <div>
          <label className="label" htmlFor="rp-asset">Equipo</label>
          <select id="rp-asset" className="input" {...register('assetId')}>
            <option value="">Ninguno (toda el área)</option>
            {assets.data?.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name} ({ASSET_CATEGORY_LABELS[a.category]})
              </option>
            ))}
          </select>
          <p className="text-xs text-slate-500 mt-1">Cuartos fríos, estanterías y puertas de muelle se crean en la pestaña Equipos.</p>
        </div>

        <div className="grid sm:grid-cols-3 gap-4">
          <div>
            <label className="label" htmlFor="rp-freq">Se repite *</label>
            <select id="rp-freq" className="input" {...register('frequency')}>
              <option value="DIARIA">Por días</option>
              <option value="SEMANAL">Por semanas</option>
              <option value="MENSUAL">Por meses</option>
            </select>
          </div>
          <div>
            <label className="label" htmlFor="rp-every">{frequency === 'SEMANAL' ? 'Cada cuántas semanas' : `Cada cuántos ${unit}`}</label>
            <input
              id="rp-every"
              className="input"
              inputMode="numeric"
              {...register('every', { validate: (v) => (/^\d+$/.test(v) && Number(v) >= 1 && Number(v) <= 31) || 'Entre 1 y 31' })}
            />
            {err('every')}
          </div>
          <div>
            <label className="label" htmlFor="rp-start">Desde *</label>
            <input id="rp-start" type="date" className="input" {...register('startDate', { required: 'Requerido' })} />
            {err('startDate')}
          </div>
        </div>

        {frequency === 'SEMANAL' && (
          <div>
            <div className="label">Qué días *</div>
            <div className="flex flex-wrap gap-2">
              {WEEKDAYS.map(([n, letter, name]) => (
                <button
                  key={n}
                  type="button"
                  aria-label={name}
                  aria-pressed={weekdays.includes(n)}
                  onClick={() => toggleDay(n)}
                  className={clsx(
                    'w-10 h-10 rounded-full border text-sm font-semibold',
                    weekdays.includes(n) ? 'border-brand-600 bg-brand-600 text-white' : 'border-slate-300 text-slate-700',
                  )}
                >
                  {letter}
                </button>
              ))}
            </div>
            {weekdaysMissing && formState.isSubmitted && <p className="text-xs text-red-600 mt-1">Elige al menos un día</p>}
          </div>
        )}
        <p className="text-sm text-slate-600">
          {frequencyText({ frequency, every: Number(every) || 1, weekdays, startDate: getValues('startDate') || today() })}
        </p>

        <div className="grid sm:grid-cols-2 gap-4">
          <div>
            <label className="label" htmlFor="rp-resp">Responsable *</label>
            <select id="rp-resp" className="input" {...register('responsibleId', { required: 'Elige el responsable' })}>
              <option value="">Selecciona…</option>
              {people.data?.map((p) => <option key={p.id} value={p.id}>{p.fullName}</option>)}
            </select>
            {err('responsibleId')}
            <p className="text-xs text-slate-500 mt-1">Solo esta persona la marca como hecha.</p>
          </div>
          <div>
            <label className="label" htmlFor="rp-team">Equipo de trabajo</label>
            <input id="rp-team" className="input" placeholder="Ej: Marta, Jorge, Luis" {...register('team')} />
            <p className="text-xs text-slate-500 mt-1">Nombres separados por coma. No necesitan usuario.</p>
          </div>
        </div>

        <div>
          <label className="label" htmlFor="rp-instr">Qué hay que hacer</label>
          <textarea
            id="rp-instr"
            className="input"
            rows={3}
            maxLength={1000}
            placeholder={kind === 'ASEO' ? 'Ej: barrer, lavar pisos con desengrasante, limpiar cortinas y puertas' : 'Ej: revisar empaques, lubricar rieles, probar sensores'}
            {...register('instructions')}
          />
        </div>

        {plan && (
          <label className="flex items-center gap-2 text-sm font-medium text-slate-800">
            <input type="checkbox" className="w-4 h-4" {...register('isActive')} /> Activo (si lo desactivas, deja de crear fechas nuevas)
          </label>
        )}
        {plan && <p className="text-xs text-slate-600">Al guardar se rehacen las fechas desde hoy. Lo ya hecho y lo atrasado se conserva.</p>}

        {save.error && (
          <div role="alert" className="rounded-md bg-red-50 border border-red-200 text-red-800 text-sm p-3">
            {apiError(save.error, 'No se pudo guardar el plan')}
          </div>
        )}
        <div className="flex justify-end gap-2">
          <button type="button" className="btn-secondary" onClick={onClose}>
            Cerrar
          </button>
          <button type="submit" className="btn-primary" disabled={save.isPending}>
            {save.isPending ? 'Guardando…' : plan ? 'Guardar cambios' : 'Crear plan'}
          </button>
        </div>
      </form>
    </Modal>
  );
}

// ---------- Ver / cerrar una tarea ----------

function TaskModal({ taskId, onClose }: { taskId: string; onClose: () => void }) {
  const user = useAuthStore((s) => s.user);
  const isSupervisor = user?.role === 'ADMIN' || user?.role === 'SUPERVISOR';
  const queryClient = useQueryClient();
  const { data: t, error } = useQuery({
    queryKey: ['routines', 'task', taskId],
    queryFn: async () => (await api.get<RoutineTask>(`/routines/tasks/${taskId}`)).data,
  });
  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: ['routines'] });
    queryClient.invalidateQueries({ queryKey: ['dashboard'] });
  };

  const [team, setTeam] = useState<string | null>(null);
  const [notes, setNotes] = useState('');
  const [provider, setProvider] = useState('');
  const [cost, setCost] = useState('');
  const [skipping, setSkipping] = useState(false);
  const [reason, setReason] = useState('');
  const [photoBusy, setPhotoBusy] = useState(false);

  const done = useMutation({
    mutationFn: async () =>
      api.post(`/routines/tasks/${taskId}/done`, {
        notes: notes.trim() || undefined,
        team: splitNames(team ?? t?.team.join(', ') ?? ''),
        providerName: provider.trim() || undefined,
        cost: cost.trim() ? Number(cost.replace(/\./g, '').replace(',', '.')) : undefined,
      }),
    onSuccess: () => {
      refresh();
      onClose();
    },
  });
  const skip = useMutation({
    mutationFn: async () => api.post(`/routines/tasks/${taskId}/skip`, { reason: reason.trim() }),
    onSuccess: () => {
      refresh();
      onClose();
    },
  });
  const reassign = useMutation({
    mutationFn: async (responsibleId: string) => api.patch(`/routines/tasks/${taskId}`, { responsibleId }),
    onSuccess: refresh,
  });
  const people = useQuery({
    queryKey: ['routines', 'people'],
    enabled: isSupervisor,
    queryFn: async () => (await api.get<Person[]>('/routines/people')).data,
  });

  if (!t) {
    return (
      <Modal open title="Tarea" onClose={onClose} size="md">
        {error ? <div role="alert" className="text-sm text-red-700">{apiError(error, 'No se pudo abrir la tarea')}</div> : <div className="text-sm text-slate-500">Cargando…</div>}
      </Modal>
    );
  }

  const pending = t.status === 'PENDIENTE';
  const mine = t.responsibleId === user?.id;
  const canPhotos = t.status !== 'NO_REALIZADA' && (mine || isSupervisor);
  const tooEarly = t.dueDate > shift(today(), 7);
  const error2 = done.error ?? skip.error ?? reassign.error;

  return (
    <Modal open title={t.plan.name} onClose={onClose} size="md">
      <div className="space-y-4">
        <div className="text-sm text-slate-700 space-y-1">
          <div className="flex flex-wrap gap-1">
            <span className={t.plan.kind === 'ASEO' ? 'badge-cyan' : 'badge-blue'}>{ROUTINE_KIND_LABELS[t.plan.kind]}</span>
            <span className={STATUS_BADGE[t.status]}>{ROUTINE_TASK_STATUS_LABELS[t.status]}</span>
          </div>
          <div>
            <span className="inline-block first-letter:uppercase">{dayLabel(t.dueDate)}</span> · {t.plan.area}
            {t.plan.asset && ` · ${t.plan.asset.name}`}
          </div>
          <div>Responsable: {t.responsible.fullName}</div>
          {t.plan.instructions && <div className="whitespace-pre-line text-slate-600">{t.plan.instructions}</div>}
        </div>

        {t.status === 'HECHA' && t.doneAt && (
          <div className="rounded-md bg-green-50 border border-green-200 text-green-900 text-sm p-3 space-y-1">
            <div>
              Hecha por <strong>{t.doneBy}</strong> · {time(t.doneAt)}
            </div>
            {t.team.length > 0 && <div>Equipo: {t.team.join(', ')}</div>}
            {t.providerName && <div>Técnico: {t.providerName}</div>}
            {t.cost != null && <div>Costo: {fmtMoney(t.cost)}</div>}
            {t.notes && <div className="whitespace-pre-line">{t.notes}</div>}
          </div>
        )}
        {t.status === 'NO_REALIZADA' && (
          <div className="rounded-md bg-slate-50 border border-slate-200 text-slate-800 text-sm p-3">
            No se hizo (marcó {t.skippedBy}
            {t.skippedAt && `, ${time(t.skippedAt)}`}): {t.skipReason}
          </div>
        )}

        {canPhotos && (
          <div>
            <div className="label">Fotos {pending && '(opcional)'}</div>
            <PhotoGallery
              photos={t.photos ?? []}
              onUpload={async (file) => {
                setPhotoBusy(true);
                try {
                  const form = new FormData();
                  form.append('photo', file);
                  await api.post(`/routines/tasks/${taskId}/photos`, form, { headers: { 'Content-Type': 'multipart/form-data' } });
                  refresh();
                } finally {
                  setPhotoBusy(false);
                }
              }}
              onDelete={async (photo: Photo) => {
                await api.delete(`/routines/tasks/${taskId}/photos/${photo.id}`);
                refresh();
              }}
            />
          </div>
        )}
        {!canPhotos && (t.photos?.length ?? 0) > 0 && <PhotoGallery photos={t.photos ?? []} readonly onUpload={async () => undefined} />}

        {pending && mine && (
          <form
            className="space-y-3 border-t border-slate-100 pt-4"
            onSubmit={(e) => {
              e.preventDefault();
              done.mutate();
            }}
          >
            <div>
              <label className="label" htmlFor="rt-team">Quiénes la hicieron</label>
              <input
                id="rt-team"
                className="input"
                placeholder="Nombres separados por coma"
                value={team ?? t.team.join(', ')}
                onChange={(e) => setTeam(e.target.value)}
              />
            </div>
            {t.plan.kind === 'PREVENTIVO' && (
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="label" htmlFor="rt-prov">Técnico o empresa</label>
                  <input id="rt-prov" className="input" maxLength={100} value={provider} onChange={(e) => setProvider(e.target.value)} />
                </div>
                <div>
                  <label className="label" htmlFor="rt-cost">Costo</label>
                  <input id="rt-cost" className="input" inputMode="decimal" placeholder="0" value={cost} onChange={(e) => setCost(e.target.value)} />
                </div>
              </div>
            )}
            <div>
              <label className="label" htmlFor="rt-notes">Observaciones</label>
              <textarea
                id="rt-notes"
                className="input"
                rows={2}
                maxLength={1000}
                placeholder="Ej: se encontró hielo en la puerta, se avisó al supervisor"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
              />
            </div>
            {tooEarly ? (
              <p className="text-sm text-slate-600">Se puede marcar hasta con 7 días de anticipación.</p>
            ) : (
              <button type="submit" className="btn-primary w-full py-3" disabled={done.isPending || photoBusy}>
                {done.isPending ? 'Guardando…' : photoBusy ? 'Subiendo foto…' : 'Marcar como hecha'}
              </button>
            )}
          </form>
        )}
        {pending && !mine && !isSupervisor && (
          <p className="text-sm text-slate-600">Solo {t.responsible.fullName} puede marcarla como hecha.</p>
        )}

        {pending && isSupervisor && (
          <div className="border-t border-slate-100 pt-4 space-y-3">
            <div>
              <label className="label" htmlFor="rt-resp">Reasignar a</label>
              <select
                id="rt-resp"
                className="input"
                value={t.responsibleId}
                disabled={reassign.isPending}
                onChange={(e) => reassign.mutate(e.target.value)}
              >
                {!people.data?.some((p) => p.id === t.responsibleId) && <option value={t.responsibleId}>{t.responsible.fullName}</option>}
                {people.data?.map((p) => <option key={p.id} value={p.id}>{p.fullName}</option>)}
              </select>
            </div>
            {!skipping ? (
              <button type="button" className="btn-secondary" onClick={() => setSkipping(true)}>
                No se hizo
              </button>
            ) : (
              <form
                className="space-y-2"
                onSubmit={(e) => {
                  e.preventDefault();
                  skip.mutate();
                }}
              >
                <label className="label" htmlFor="rt-reason">¿Por qué no se hizo? *</label>
                <textarea id="rt-reason" className="input" rows={2} required minLength={3} maxLength={500} value={reason} onChange={(e) => setReason(e.target.value)} />
                <div className="flex gap-2 justify-end">
                  <button type="button" className="btn-secondary" onClick={() => setSkipping(false)}>
                    Volver
                  </button>
                  <button type="submit" className="btn-danger" disabled={skip.isPending}>
                    Marcar no realizada
                  </button>
                </div>
              </form>
            )}
          </div>
        )}

        {error2 && (
          <div role="alert" className="rounded-md bg-red-50 border border-red-200 text-red-800 text-sm p-3">
            {apiError(error2, 'No se pudo guardar')}
          </div>
        )}
      </div>
    </Modal>
  );
}
