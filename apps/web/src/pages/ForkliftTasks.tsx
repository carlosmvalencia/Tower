import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useForm, useWatch } from 'react-hook-form';
import clsx from 'clsx';
import { ArrowRight, Plus } from 'lucide-react';
import { api } from '../lib/api';
import { useAuthStore } from '../lib/auth-store';
import { apiError } from '../lib/errors';
import {
  ENVIRONMENT_LABELS,
  FORKLIFT_TASK_STATUS_LABELS,
  FORKLIFT_TASK_TYPE_LABELS,
  type CustomerOption,
  type Environment,
  type ForkliftTask,
  type ForkliftTaskType,
} from '../lib/types';
import { EnvironmentBadge } from '../components/EnvironmentBadge';
import { Modal } from '../components/Modal';
import { PageHeader } from '../components/PageHeader';

type Tab = 'mine' | 'open' | 'done';
interface Option {
  id: string;
  name?: string;
  fullName?: string;
  code?: string;
}

const REFRESH_MS = 30_000;
const FLOOR = 'Piso';
const TYPES = Object.keys(FORKLIFT_TASK_TYPE_LABELS) as ForkliftTaskType[];

/** Día de hoy en hora local (AAAA-MM-DD). */
const today = () => new Date().toLocaleDateString('sv-SE');
const time = (iso: string) => new Date(iso).toLocaleTimeString('es-CO', { hour: 'numeric', minute: '2-digit' });

function minutes(from: string, to: string | number = Date.now()): string {
  const m = Math.max(0, Math.round((new Date(to).getTime() - new Date(from).getTime()) / 60_000));
  return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')} min`;
}

export function ForkliftTasksPage() {
  const user = useAuthStore((s) => s.user);
  const isSupervisor = user?.role === 'ADMIN' || user?.role === 'SUPERVISOR';
  const isAdmin = user?.role === 'ADMIN';
  const [tab, setTab] = useState<Tab>(isSupervisor ? 'open' : 'mine');
  const [date, setDate] = useState(today());
  const [editing, setEditing] = useState<ForkliftTask | 'new' | null>(null);
  const [finishing, setFinishing] = useState<ForkliftTask | null>(null);
  const [cancelling, setCancelling] = useState<ForkliftTask | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  // Vuelve a pintar los tiempos transcurridos.
  const [, setTick] = useState(0);
  useEffect(() => {
    const t = setInterval(() => setTick((v) => v + 1), REFRESH_MS);
    return () => clearInterval(t);
  }, []);

  const params =
    tab === 'done'
      ? { scope: 'done', date }
      : { scope: 'open', ...(tab === 'mine' ? { assignedToId: user?.id } : {}) };
  const { data, error, isLoading } = useQuery({
    queryKey: ['forklift-tasks', params],
    refetchInterval: REFRESH_MS,
    queryFn: async () => (await api.get<ForkliftTask[]>('/forklift-tasks', { params })).data,
  });

  const queryClient = useQueryClient();
  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: ['forklift-tasks'] });
    queryClient.invalidateQueries({ queryKey: ['dashboard'] });
  };
  const start = useMutation({
    mutationFn: async (t: ForkliftTask) => api.post(`/forklift-tasks/${t.id}/start`),
    onSuccess: () => {
      setActionError(null);
      refresh();
    },
    onError: (e) => setActionError(apiError(e, 'No se pudo iniciar la tarea')),
  });
  const remove = useMutation({
    mutationFn: async (t: ForkliftTask) => api.delete(`/forklift-tasks/${t.id}`),
    onSuccess: () => {
      setActionError(null);
      refresh();
    },
    onError: (e) => setActionError(apiError(e, 'No se pudo eliminar la tarea')),
  });

  const tabs: [Tab, string][] = [
    ['mine', 'Mis tareas'],
    ['open', 'Por hacer'],
    ['done', 'Terminadas'],
  ];

  return (
    <div className="max-w-4xl">
      <PageHeader
        title="Tareas de montacargas"
        subtitle="Movimientos de estibas asignados a cada montacarguista"
        actions={
          isSupervisor && (
            <button className="btn-primary whitespace-nowrap" onClick={() => setEditing('new')}>
              <Plus size={16} className="mr-1" /> Nueva
            </button>
          )
        }
      />

      <div className="flex flex-wrap items-center gap-2 mb-4">
        <div className="flex rounded-md border border-slate-300 bg-white overflow-hidden">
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
        {tab === 'done' && (
          <input
            type="date"
            aria-label="Día"
            className="input w-[150px]"
            value={date}
            max={today()}
            onChange={(e) => setDate(e.target.value || today())}
          />
        )}
      </div>

      {actionError && (
        <div role="alert" className="rounded-md bg-red-50 border border-red-200 text-red-800 text-sm p-3 mb-4">
          {actionError}
        </div>
      )}
      {error && <div role="alert" className="text-sm text-red-700">{apiError(error, 'No se pudieron cargar las tareas')}</div>}
      {isLoading && <div className="text-slate-500 text-sm">Cargando…</div>}

      <div className="space-y-3">
        {data?.map((t) => {
          // Solo el asignado inicia y termina: así queda su usuario en el registro.
          const canWork = t.assignedToId === user?.id;
          const open = t.status === 'PENDIENTE' || t.status === 'EN_CURSO';
          // Una a la vez por persona: la API lo exige; aquí se explica antes de intentarlo.
          const busyWith = data.find((x) => x.status === 'EN_CURSO' && x.assignedToId === t.assignedToId && x.id !== t.id);
          return (
            <div
              key={t.id}
              className={clsx(
                'card p-4',
                t.status === 'EN_CURSO' && 'border-l-4 border-l-brand-600',
                t.urgent && t.status === 'PENDIENTE' && 'border-l-4 border-l-red-600',
              )}
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="font-semibold text-slate-900">
                  <span className="font-mono text-sm text-slate-500 mr-2">{t.code}</span>
                  {FORKLIFT_TASK_TYPE_LABELS[t.type]}
                </div>
                <div className="flex flex-wrap gap-1">
                  {t.urgent && open && <span className="badge-red">Urgente</span>}
                  <EnvironmentBadge environment={t.environment} />
                  <span className={STATUS_BADGE[t.status]}>{FORKLIFT_TASK_STATUS_LABELS[t.status]}</span>
                </div>
              </div>

              <div className="flex items-center gap-2 text-lg font-semibold text-slate-900 mt-2 break-all">
                {t.fromLocation} <ArrowRight size={18} className="text-slate-400 shrink-0" /> {t.toLocation}
              </div>
              <div className="text-sm text-slate-700 mt-1">
                {[
                  `${t.pallets} ${t.pallets === 1 ? 'estiba' : 'estibas'}`,
                  t.palletCode && `cédula ${t.palletCode}`,
                  t.customer?.name,
                  t.description,
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </div>
              {t.notes && <div className="text-sm text-slate-600 mt-1 whitespace-pre-line">{t.notes}</div>}

              <div className="text-xs text-slate-500 mt-2">
                {[
                  `Asignada a ${t.assignedTo.fullName}`,
                  t.asset && t.asset.name,
                  `creó ${t.createdBy} a las ${time(t.createdAt)}`,
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </div>
              <div className="text-sm mt-1">
                {t.status === 'PENDIENTE' && <span className="text-amber-800">Esperando hace {minutes(t.createdAt)}</span>}
                {t.status === 'EN_CURSO' && t.startedAt && (
                  <span className="text-brand-700">
                    En curso hace {minutes(t.startedAt)} (inició {t.startedBy ?? t.assignedTo.fullName} a las {time(t.startedAt)})
                  </span>
                )}
                {t.status === 'TERMINADA' && t.startedAt && t.finishedAt && (
                  <span className="text-green-800">
                    Terminó {t.finishedBy ?? t.assignedTo.fullName} a las {time(t.finishedAt)} · tomó {minutes(t.startedAt, t.finishedAt)} · esperó{' '}
                    {minutes(t.createdAt, t.startedAt)}
                  </span>
                )}
                {t.status === 'CANCELADA' && (
                  <span className="text-slate-600">
                    Cancelada por {t.cancelledBy}
                    {t.cancelledAt && ` a las ${time(t.cancelledAt)}`}: {t.cancelReason}
                  </span>
                )}
              </div>
              {t.finishNote && <div className="text-sm text-slate-700 mt-1">Novedad: {t.finishNote}</div>}

              {((open && (canWork || isSupervisor)) || isAdmin) && (
                <div className="flex flex-wrap gap-2 mt-3">
                  {canWork && t.status === 'PENDIENTE' && busyWith && (
                    <span className="text-sm text-slate-600 self-center flex-1">Primero termina {busyWith.code}</span>
                  )}
                  {canWork && t.status === 'PENDIENTE' && !busyWith && (
                    <button
                      className="btn-primary flex-1 sm:flex-none py-3 sm:py-2"
                      disabled={start.isPending}
                      onClick={() => start.mutate(t)}
                    >
                      Iniciar
                    </button>
                  )}
                  {canWork && t.status === 'EN_CURSO' && (
                    <button className="btn-primary flex-1 sm:flex-none py-3 sm:py-2" onClick={() => setFinishing(t)}>
                      Terminar
                    </button>
                  )}
                  {isSupervisor && open && (
                    <>
                      <button className="btn-secondary" onClick={() => setEditing(t)}>
                        Editar
                      </button>
                      <button className="btn-secondary" onClick={() => setCancelling(t)}>
                        Cancelar
                      </button>
                    </>
                  )}
                  {isAdmin && (
                    <button
                      className="btn-secondary text-red-700"
                      disabled={remove.isPending}
                      onClick={() => {
                        if (window.confirm(`¿Eliminar la tarea ${t.code}? Se borra del todo y no queda en el historial.`)) {
                          remove.mutate(t);
                        }
                      }}
                    >
                      Eliminar
                    </button>
                  )}
                </div>
              )}
            </div>
          );
        })}
        {data?.length === 0 && (
          <div className="text-center text-slate-500 py-10">
            {tab === 'mine' ? 'No tienes tareas pendientes' : tab === 'open' ? 'No hay tareas por hacer' : 'Ninguna tarea terminada ese día'}
          </div>
        )}
      </div>

      {editing && (
        <TaskFormModal task={editing === 'new' ? null : editing} onClose={() => setEditing(null)} onSaved={refresh} />
      )}
      {finishing && <FinishModal task={finishing} onClose={() => setFinishing(null)} onDone={refresh} />}
      {cancelling && <CancelModal task={cancelling} onClose={() => setCancelling(null)} onDone={refresh} />}
    </div>
  );
}

const STATUS_BADGE: Record<ForkliftTask['status'], string> = {
  PENDIENTE: 'badge-yellow',
  EN_CURSO: 'badge-blue',
  TERMINADA: 'badge-green',
  CANCELADA: 'badge-gray',
};

// ---------- Crear / editar ----------

interface FormValues {
  type: ForkliftTaskType;
  environment: Environment | '';
  fromLocation: string;
  toLocation: string;
  pallets: string;
  palletCode: string;
  customerId: string;
  description: string;
  assignedToId: string;
  assetId: string;
  urgent: boolean;
  notes: string;
}

function emptyForm(): FormValues {
  return {
    type: 'BAJAR_A_PISO',
    environment: '',
    fromLocation: '',
    toLocation: FLOOR,
    pallets: '1',
    palletCode: '',
    customerId: '',
    description: '',
    assignedToId: '',
    assetId: '',
    urgent: false,
    notes: '',
  };
}

function TaskFormModal({ task, onClose, onSaved }: { task: ForkliftTask | null; onClose: () => void; onSaved: () => void }) {
  const [another, setAnother] = useState(false);
  const [created, setCreated] = useState<string | null>(null);
  const { register, handleSubmit, control, setValue, getValues, reset, formState } = useForm<FormValues>({
    defaultValues: task
      ? {
          type: task.type,
          environment: task.environment,
          fromLocation: task.fromLocation,
          toLocation: task.toLocation,
          pallets: String(task.pallets),
          palletCode: task.palletCode ?? '',
          customerId: task.customerId ?? '',
          description: task.description ?? '',
          assignedToId: task.assignedToId,
          assetId: task.assetId ?? '',
          urgent: task.urgent,
          notes: task.notes ?? '',
        }
      : emptyForm(),
  });
  const type = useWatch({ control, name: 'type' });
  const { errors } = formState;

  const operators = useQuery({
    queryKey: ['forklift-tasks', 'operators'],
    queryFn: async () => (await api.get<Option[]>('/forklift-tasks/operators')).data,
  });
  const forklifts = useQuery({
    queryKey: ['forklift-tasks', 'forklifts'],
    queryFn: async () => (await api.get<Option[]>('/forklift-tasks/forklifts')).data,
  });
  const customers = useQuery({
    queryKey: ['customers', 'options'],
    queryFn: async () => (await api.get<CustomerOption[]>('/customers/options')).data,
  });
  // Los <select> se pintan antes de tener opciones: al llegar, se vuelve a fijar el valor.
  useEffect(() => {
    if (operators.data) setValue('assignedToId', getValues('assignedToId'));
    if (forklifts.data) setValue('assetId', getValues('assetId'));
    if (customers.data) setValue('customerId', getValues('customerId'));
  }, [operators.data, forklifts.data, customers.data, setValue, getValues]);

  const save = useMutation({
    mutationFn: async (v: FormValues) => {
      const body = {
        ...v,
        pallets: Number(v.pallets) || 1,
        palletCode: v.palletCode.trim() || null,
        customerId: v.customerId || null,
        description: v.description.trim() || null,
        assetId: v.assetId || null,
        notes: v.notes.trim() || null,
      };
      if (!task) {
        // Al crear no se mandan vacíos: el servidor los deja en blanco.
        const created = Object.fromEntries(Object.entries(body).filter(([, x]) => x !== null));
        return (await api.post<ForkliftTask>('/forklift-tasks', created)).data;
      }
      return (await api.patch<ForkliftTask>(`/forklift-tasks/${task.id}`, body)).data;
    },
    onSuccess: (saved) => {
      onSaved();
      if (task || !another) return onClose();
      // Para varias seguidas: se conservan bodega, asignado y montacargas.
      const keep = getValues();
      reset({ ...emptyForm(), type: keep.type, environment: keep.environment, assignedToId: keep.assignedToId, assetId: keep.assetId, customerId: keep.customerId, toLocation: keep.type === 'BAJAR_A_PISO' ? FLOOR : '', fromLocation: keep.type === 'SUBIR_A_POSICION' ? FLOOR : '' });
      setCreated(saved.code);
    },
  });

  const pickType = (t: ForkliftTaskType) => {
    setValue('type', t);
    const { fromLocation, toLocation } = getValues();
    if (t === 'BAJAR_A_PISO' && !toLocation.trim()) setValue('toLocation', FLOOR);
    if (t === 'SUBIR_A_POSICION' && !fromLocation.trim()) setValue('fromLocation', FLOOR);
    if (t === 'MOVER_POSICION') {
      if (fromLocation === FLOOR) setValue('fromLocation', '');
      if (toLocation === FLOOR) setValue('toLocation', '');
    }
  };

  const required = { required: 'Requerido', validate: (v: string) => !!v.trim() || 'Requerido' };
  const err = (name: keyof FormValues) =>
    errors[name] && <p className="text-xs text-red-600 mt-1">{errors[name]?.message as string}</p>;

  return (
    <Modal open title={task ? `Editar ${task.code}` : 'Nueva tarea de montacargas'} onClose={onClose} size="lg">
      <form onSubmit={handleSubmit((v) => save.mutate(v))} className="space-y-4" noValidate>
        {created && (
          <p className="text-sm text-green-800 bg-green-50 border border-green-200 rounded-md p-2">
            Se creó {created}. Puedes seguir con la siguiente.
          </p>
        )}
        <div>
          <div className="label">Tipo *</div>
          <div className="grid grid-cols-3 gap-2">
            {TYPES.map((t) => (
              <button
                key={t}
                type="button"
                aria-pressed={type === t}
                onClick={() => pickType(t)}
                className={clsx(
                  'rounded-md border px-2 py-3 text-sm font-medium',
                  type === t ? 'border-brand-600 bg-brand-50 text-brand-800' : 'border-slate-300 text-slate-700',
                )}
              >
                {FORKLIFT_TASK_TYPE_LABELS[t]}
              </button>
            ))}
          </div>
        </div>

        <div className="grid sm:grid-cols-3 gap-4">
          <div>
            <label className="label" htmlFor="ft-env">Bodega *</label>
            <select id="ft-env" className="input" {...register('environment', { required: 'Requerido' })}>
              <option value="">Selecciona…</option>
              {Object.entries(ENVIRONMENT_LABELS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </select>
            {err('environment')}
          </div>
          <div>
            <label className="label" htmlFor="ft-from">Desde *</label>
            <input id="ft-from" className="input" placeholder="Ej: R3-N2-P4" maxLength={60} {...register('fromLocation', required)} />
            {err('fromLocation')}
          </div>
          <div>
            <label className="label" htmlFor="ft-to">Hacia *</label>
            <input id="ft-to" className="input" placeholder="Ej: Piso o R1-N1-P2" maxLength={60} {...register('toLocation', required)} />
            {err('toLocation')}
          </div>
        </div>

        <div className="grid sm:grid-cols-3 gap-4">
          <div>
            <label className="label" htmlFor="ft-pallets">Estibas</label>
            <input
              id="ft-pallets"
              className="input"
              inputMode="numeric"
              {...register('pallets', { validate: (v) => (/^\d+$/.test(v) && Number(v) >= 1 && Number(v) <= 200) || 'Entre 1 y 200' })}
            />
            {err('pallets')}
          </div>
          <div>
            <label className="label" htmlFor="ft-code">Cédula</label>
            <input id="ft-code" className="input uppercase" placeholder="TW-000123" maxLength={30} {...register('palletCode')} />
          </div>
          <div>
            <label className="label" htmlFor="ft-customer">Cliente</label>
            <select id="ft-customer" className="input" {...register('customerId')}>
              <option value="">Sin especificar</option>
              {customers.data?.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </div>
        </div>

        <div>
          <label className="label" htmlFor="ft-desc">Qué se mueve</label>
          <input id="ft-desc" className="input" placeholder="Ej: Lomo de cerdo, lote 4512" maxLength={200} {...register('description')} />
        </div>

        <div className="grid sm:grid-cols-2 gap-4">
          <div>
            <label className="label" htmlFor="ft-who">Asignar a *</label>
            <select id="ft-who" className="input" {...register('assignedToId', { required: 'Elige a quién se le asigna' })}>
              <option value="">Selecciona…</option>
              {operators.data?.map((o) => <option key={o.id} value={o.id}>{o.fullName}</option>)}
            </select>
            {err('assignedToId')}
            {operators.data?.length === 0 && (
              <p className="text-xs text-amber-800 mt-1">Nadie tiene habilitado este módulo. Actívalo en Usuarios.</p>
            )}
          </div>
          <div>
            <label className="label" htmlFor="ft-asset">Montacargas</label>
            <select id="ft-asset" className="input" {...register('assetId')}>
              <option value="">Sin especificar</option>
              {forklifts.data?.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
            </select>
          </div>
        </div>

        <div>
          <label className="label" htmlFor="ft-notes">Indicaciones</label>
          <textarea id="ft-notes" className="input" rows={2} maxLength={500} {...register('notes')} />
        </div>

        <label className="flex items-center gap-2 text-sm font-medium text-slate-800">
          <input type="checkbox" className="w-4 h-4" {...register('urgent')} /> Urgente (sale de primera en la lista)
        </label>

        {task?.status === 'EN_CURSO' && (
          <p className="text-xs text-slate-600">Si la asignas a otra persona, vuelve a quedar pendiente.</p>
        )}
        {save.error && (
          <div role="alert" className="rounded-md bg-red-50 border border-red-200 text-red-800 text-sm p-3">
            {apiError(save.error, 'No se pudo guardar la tarea')}
          </div>
        )}
        <div className="flex flex-wrap justify-end gap-2">
          <button type="button" className="btn-secondary" onClick={onClose}>
            Cerrar
          </button>
          {!task && (
            <button type="submit" className="btn-secondary" disabled={save.isPending} onClick={() => setAnother(true)}>
              Guardar y crear otra
            </button>
          )}
          <button type="submit" className="btn-primary" disabled={save.isPending} onClick={() => setAnother(false)}>
            {save.isPending ? 'Guardando…' : task ? 'Guardar cambios' : 'Crear tarea'}
          </button>
        </div>
      </form>
    </Modal>
  );
}

// ---------- Terminar / cancelar ----------

function FinishModal({ task, onClose, onDone }: { task: ForkliftTask; onClose: () => void; onDone: () => void }) {
  const [note, setNote] = useState('');
  const finish = useMutation({
    mutationFn: async () => api.post(`/forklift-tasks/${task.id}/finish`, { note: note.trim() || undefined }),
    onSuccess: () => {
      onDone();
      onClose();
    },
  });
  return (
    <Modal open title={`Terminar ${task.code}`} onClose={onClose} size="sm">
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          finish.mutate();
        }}
      >
        <p className="text-sm text-slate-700">
          {FORKLIFT_TASK_TYPE_LABELS[task.type]}: {task.fromLocation} → {task.toLocation}
        </p>
        <div>
          <label className="label" htmlFor="ft-note">Novedad (si hubo)</label>
          <textarea
            id="ft-note"
            className="input"
            rows={2}
            maxLength={500}
            placeholder="Ej: la posición destino estaba ocupada, quedó en R3-N1-P1"
            value={note}
            onChange={(e) => setNote(e.target.value)}
          />
        </div>
        {finish.error && (
          <div role="alert" className="rounded-md bg-red-50 border border-red-200 text-red-800 text-sm p-3">
            {apiError(finish.error, 'No se pudo terminar la tarea')}
          </div>
        )}
        <div className="flex justify-end gap-2">
          <button type="button" className="btn-secondary" onClick={onClose}>
            Volver
          </button>
          <button type="submit" className="btn-primary" disabled={finish.isPending}>
            {finish.isPending ? 'Guardando…' : 'Terminar tarea'}
          </button>
        </div>
      </form>
    </Modal>
  );
}

function CancelModal({ task, onClose, onDone }: { task: ForkliftTask; onClose: () => void; onDone: () => void }) {
  const [reason, setReason] = useState('');
  const cancel = useMutation({
    mutationFn: async () => api.post(`/forklift-tasks/${task.id}/cancel`, { reason: reason.trim() }),
    onSuccess: () => {
      onDone();
      onClose();
    },
  });
  return (
    <Modal open title={`Cancelar ${task.code}`} onClose={onClose} size="sm">
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          cancel.mutate();
        }}
      >
        <div>
          <label className="label" htmlFor="ft-reason">Motivo *</label>
          <textarea
            id="ft-reason"
            className="input"
            rows={2}
            required
            minLength={3}
            maxLength={500}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
          />
        </div>
        {cancel.error && (
          <div role="alert" className="rounded-md bg-red-50 border border-red-200 text-red-800 text-sm p-3">
            {apiError(cancel.error, 'No se pudo cancelar la tarea')}
          </div>
        )}
        <div className="flex justify-end gap-2">
          <button type="button" className="btn-secondary" onClick={onClose}>
            Volver
          </button>
          <button type="submit" className="btn-danger" disabled={cancel.isPending}>
            {cancel.isPending ? 'Cancelando…' : 'Cancelar tarea'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
