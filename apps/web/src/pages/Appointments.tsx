import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import clsx from 'clsx';
import { Ban, CheckCircle2, Pencil, Plus, Truck, XCircle } from 'lucide-react';
import { api } from '../lib/api';
import {
  APPOINTMENT_PURPOSE_LABELS,
  APPOINTMENT_STATUS_LABELS,
  DOCK_TYPE_LABELS,
  type AppointmentPurpose,
  type CustomerOption,
  type DayAgenda,
  type Dock,
  type DockAppointment,
} from '../lib/types';
import { PageHeader } from '../components/PageHeader';
import { Modal } from '../components/Modal';

function today(): string {
  return new Date().toLocaleDateString('sv-SE');
}

function localTime(iso: string): string {
  return new Date(iso).toLocaleTimeString('es-CO', { hour: '2-digit', minute: '2-digit', hour12: false });
}

const statusColor: Record<string, string> = {
  PROGRAMADA: 'bg-brand-100 border-brand-400 text-brand-900',
  EN_MUELLE: 'bg-blue-100 border-blue-500 text-blue-900',
  COMPLETADA: 'bg-green-100 border-green-500 text-green-900',
  NO_SHOW: 'bg-red-50 border-red-300 text-red-800 opacity-70',
  CANCELADA: 'bg-slate-100 border-slate-300 text-slate-500 opacity-70',
};

interface FormValues {
  dockId: string;
  purpose: AppointmentPurpose;
  startTime: string;
  durationMin: string;
  partyName: string;
  customerId: string;
  vehiclePlate: string;
  driverName: string;
  contactPhone: string;
  expected: string;
  notes: string;
}

export function AppointmentsPage() {
  const queryClient = useQueryClient();
  const [date, setDate] = useState(today());
  const [formModal, setFormModal] = useState<{ editing?: DockAppointment; dockId?: string; startTime?: string } | null>(null);
  const [detail, setDetail] = useState<DockAppointment | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  const { data: agenda, isLoading } = useQuery({
    queryKey: ['agenda', date],
    queryFn: async () => (await api.get<DayAgenda>('/appointments/agenda', { params: { date } })).data,
  });

  const customers = useQuery({
    queryKey: ['customers', 'options'],
    queryFn: async () => (await api.get<CustomerOption[]>('/customers/options')).data,
  });

  const refresh = () => queryClient.invalidateQueries({ queryKey: ['agenda'] });

  const { register, handleSubmit, reset, formState: { errors } } = useForm<FormValues>();

  const hours = useMemo(() => {
    if (!agenda) return [];
    const out: number[] = [];
    for (let h = agenda.startHour; h < agenda.endHour; h++) out.push(h);
    return out;
  }, [agenda]);

  const openCreate = (dockId?: string, hour?: number) => {
    reset({
      dockId: dockId ?? '',
      purpose: 'RECIBO',
      startTime: hour != null ? `${String(hour).padStart(2, '0')}:00` : '08:00',
      durationMin: '60',
      partyName: '',
      customerId: '',
      vehiclePlate: '',
      driverName: '',
      contactPhone: '',
      expected: '',
      notes: '',
    });
    setFormError(null);
    setFormModal({ dockId, startTime: hour != null ? `${hour}:00` : undefined });
  };

  const openEdit = (a: DockAppointment) => {
    const start = new Date(a.startAt);
    const durationMin = Math.round((new Date(a.endAt).getTime() - start.getTime()) / 60000);
    reset({
      dockId: a.dockId,
      purpose: a.purpose,
      startTime: localTime(a.startAt),
      durationMin: String(durationMin),
      partyName: a.partyName,
      customerId: a.customerId ?? '',
      vehiclePlate: a.vehiclePlate ?? '',
      driverName: a.driverName ?? '',
      contactPhone: a.contactPhone ?? '',
      expected: a.expected ?? '',
      notes: a.notes ?? '',
    });
    setFormError(null);
    setDetail(null);
    setFormModal({ editing: a });
  };

  const save = useMutation({
    mutationFn: async (v: FormValues) => {
      const startAt = new Date(`${date}T${v.startTime}:00`);
      const endAt = new Date(startAt.getTime() + Number(v.durationMin) * 60000);
      const payload = {
        dockId: v.dockId,
        purpose: v.purpose,
        startAt: startAt.toISOString(),
        endAt: endAt.toISOString(),
        partyName: v.partyName.trim(),
        customerId: v.customerId || undefined,
        vehiclePlate: v.vehiclePlate.trim() || undefined,
        driverName: v.driverName.trim() || undefined,
        contactPhone: v.contactPhone.trim() || undefined,
        expected: v.expected.trim() || undefined,
        notes: v.notes.trim() || undefined,
      };
      if (formModal?.editing) return api.patch(`/appointments/${formModal.editing.id}`, payload);
      return api.post('/appointments', payload);
    },
    onSuccess: () => {
      refresh();
      setFormModal(null);
    },
    onError: (e: unknown) => {
      const msg = (e as { response?: { data?: { message?: string } } })?.response?.data?.message;
      setFormError(msg ?? 'No se pudo guardar la cita');
    },
  });

  const transition = useMutation({
    mutationFn: async ({ id, action }: { id: string; action: string }) =>
      (await api.post<DockAppointment>(`/appointments/${id}/${action}`)).data,
    onSuccess: (updated) => {
      refresh();
      setDetail(updated);
    },
  });

  const enabledDocks = agenda?.docks.filter((d) => d.isEnabled) ?? [];
  const HOUR_PX = 64;

  const blockStyle = (a: DockAppointment) => {
    if (!agenda) return {};
    const start = new Date(a.startAt);
    const end = new Date(a.endAt);
    const startH = start.getHours() + start.getMinutes() / 60;
    const endH = end.getHours() + end.getMinutes() / 60;
    return {
      top: (startH - agenda.startHour) * HOUR_PX,
      height: Math.max((endH - startH) * HOUR_PX - 2, 24),
    };
  };

  return (
    <div>
      <PageHeader
        title="Citas de muelle"
        subtitle="Agenda de recibos y despachos por muelle"
        actions={
          <button className="btn-primary" onClick={() => openCreate()}>
            <Plus size={16} className="mr-1" /> Nueva cita
          </button>
        }
      />

      <div className="flex flex-wrap items-center gap-3 mb-4">
        <input type="date" className="input max-w-[180px]" value={date} onChange={(e) => setDate(e.target.value)} />
        {agenda && (
          <span className="text-xs text-slate-500">
            Horario de recibo: {String(agenda.startHour).padStart(2, '0')}:00–{String(agenda.endHour).padStart(2, '0')}:00
          </span>
        )}
      </div>

      {isLoading && <div className="text-slate-500 text-sm">Cargando agenda…</div>}

      {/* ---------- Agenda (desktop) ---------- */}
      {agenda && (
        <div className="hidden md:block card overflow-x-auto">
          <div className="min-w-[860px]">
            {/* Encabezados de muelles */}
            <div className="grid" style={{ gridTemplateColumns: `56px repeat(${agenda.docks.length}, 1fr)` }}>
              <div />
              {agenda.docks.map((dock) => (
                <div key={dock.id} className={clsx('px-2 py-2 text-center border-l border-slate-100', !dock.isEnabled && 'bg-slate-50')}>
                  <div className={clsx('font-semibold text-sm', !dock.isEnabled && 'text-slate-400 line-through')}>
                    {dock.name}
                  </div>
                  <div className="text-[10px] text-slate-400">
                    {DOCK_TYPE_LABELS[dock.type]}
                    {!dock.isEnabled && ' · FUERA DE USO'}
                  </div>
                  {dock.restriction && dock.isEnabled && (
                    <div className="text-[10px] text-amber-700">{dock.restriction}</div>
                  )}
                </div>
              ))}
            </div>

            {/* Rejilla horaria */}
            <div className="grid border-t border-slate-200" style={{ gridTemplateColumns: `56px repeat(${agenda.docks.length}, 1fr)` }}>
              {/* Columna de horas */}
              <div>
                {hours.map((h) => (
                  <div key={h} className="text-[11px] text-slate-400 text-right pr-2 border-b border-slate-100" style={{ height: HOUR_PX }}>
                    {String(h).padStart(2, '0')}:00
                  </div>
                ))}
              </div>
              {/* Columnas de muelles */}
              {agenda.docks.map((dock) => (
                <div key={dock.id} className={clsx('relative border-l border-slate-100', !dock.isEnabled && 'bg-slate-50')}>
                  {hours.map((h) => (
                    <div
                      key={h}
                      className={clsx('border-b border-slate-100', dock.isEnabled && 'cursor-pointer hover:bg-brand-50')}
                      style={{ height: HOUR_PX }}
                      onClick={() => dock.isEnabled && openCreate(dock.id, h)}
                    />
                  ))}
                  {agenda.appointments
                    .filter((a) => a.dockId === dock.id)
                    .map((a) => (
                      <button
                        key={a.id}
                        className={clsx(
                          'absolute inset-x-0.5 rounded border-l-4 px-1.5 py-0.5 text-left text-[11px] leading-tight overflow-hidden',
                          statusColor[a.status],
                        )}
                        style={blockStyle(a)}
                        onClick={() => setDetail(a)}
                      >
                        <div className="font-semibold truncate">{a.partyName}</div>
                        <div className="truncate">
                          {localTime(a.startAt)}–{localTime(a.endAt)} · {APPOINTMENT_PURPOSE_LABELS[a.purpose]}
                        </div>
                      </button>
                    ))}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ---------- Lista (móvil) ---------- */}
      {agenda && (
        <div className="md:hidden space-y-2">
          {agenda.appointments.length === 0 && (
            <div className="text-center text-slate-400 py-8">Sin citas este día</div>
          )}
          {agenda.appointments.map((a) => (
            <button key={a.id} className={clsx('w-full text-left card p-3 border-l-4', statusColor[a.status])} onClick={() => setDetail(a)}>
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold text-sm">
                  {localTime(a.startAt)}–{localTime(a.endAt)}
                </span>
                <span className="text-xs">{a.dock?.name}</span>
              </div>
              <div className="text-sm">{a.partyName}</div>
              <div className="text-xs opacity-80">
                {APPOINTMENT_PURPOSE_LABELS[a.purpose]} · {APPOINTMENT_STATUS_LABELS[a.status]}
                {a.vehiclePlate && ` · ${a.vehiclePlate}`}
              </div>
            </button>
          ))}
        </div>
      )}

      {/* ---------- Modal crear/editar ---------- */}
      <Modal
        open={!!formModal}
        title={formModal?.editing ? `Editar ${formModal.editing.code}` : `Nueva cita — ${date}`}
        onClose={() => setFormModal(null)}
      >
        <form onSubmit={handleSubmit((v) => save.mutate(v))} className="space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="label">Muelle *</label>
              <select className="input" {...register('dockId', { required: 'Requerido' })}>
                <option value="">Selecciona…</option>
                {enabledDocks.map((d: Dock) => (
                  <option key={d.id} value={d.id}>
                    {d.name} ({DOCK_TYPE_LABELS[d.type]}){d.restriction ? ` — ${d.restriction}` : ''}
                  </option>
                ))}
              </select>
              {errors.dockId && <p className="text-xs text-red-600 mt-1">{errors.dockId.message}</p>}
            </div>
            <div>
              <label className="label">Propósito *</label>
              <select className="input" {...register('purpose')}>
                <option value="RECIBO">Recibo</option>
                <option value="DESPACHO">Despacho</option>
              </select>
            </div>
            <div>
              <label className="label">Hora inicio *</label>
              <input className="input" type="time" step={1800} {...register('startTime', { required: true })} />
            </div>
            <div>
              <label className="label">Duración *</label>
              <select className="input" {...register('durationMin')}>
                <option value="30">30 min</option>
                <option value="60">1 hora</option>
                <option value="90">1.5 horas</option>
                <option value="120">2 horas</option>
                <option value="180">3 horas</option>
                <option value="240">4 horas</option>
              </select>
            </div>
          </div>
          <div>
            <label className="label">Proveedor / transportador *</label>
            <input className="input" {...register('partyName', { required: 'Requerido' })} />
            {errors.partyName && <p className="text-xs text-red-600 mt-1">{errors.partyName.message}</p>}
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="label">Cliente relacionado</label>
              <select className="input" {...register('customerId')}>
                <option value="">Ninguno</option>
                {customers.data?.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="label">Placa</label>
              <input className="input uppercase" {...register('vehiclePlate')} />
            </div>
            <div>
              <label className="label">Conductor</label>
              <input className="input" {...register('driverName')} />
            </div>
            <div>
              <label className="label">Teléfono de contacto</label>
              <input className="input" inputMode="tel" {...register('contactPhone')} />
            </div>
          </div>
          <div>
            <label className="label">Mercancía esperada</label>
            <input className="input" placeholder="Ej: 24 estibas congelado / 800 cajas" {...register('expected')} />
          </div>
          <div>
            <label className="label">Notas</label>
            <textarea className="input" rows={2} {...register('notes')} />
          </div>
          {formError && (
            <div className="rounded-md bg-red-50 border border-red-200 text-red-800 text-sm p-3">{formError}</div>
          )}
          <div className="flex justify-end gap-2">
            <button type="button" className="btn-secondary" onClick={() => setFormModal(null)}>
              Cancelar
            </button>
            <button type="submit" className="btn-primary" disabled={save.isPending}>
              {save.isPending ? 'Guardando…' : 'Guardar cita'}
            </button>
          </div>
        </form>
      </Modal>

      {/* ---------- Modal detalle ---------- */}
      <Modal open={!!detail} title={detail ? `${detail.code} — ${detail.partyName}` : ''} onClose={() => setDetail(null)} size="sm">
        {detail && (
          <div className="space-y-3 text-sm">
            <div className="flex flex-wrap gap-1.5">
              <span className={clsx('badge', statusColor[detail.status])}>{APPOINTMENT_STATUS_LABELS[detail.status]}</span>
              <span className="badge-gray">{APPOINTMENT_PURPOSE_LABELS[detail.purpose]}</span>
              <span className="badge-gray">{detail.dock?.name}</span>
            </div>
            <div>
              <strong>
                {localTime(detail.startAt)}–{localTime(detail.endAt)}
              </strong>{' '}
              · {new Date(detail.startAt).toLocaleDateString('es-CO')}
            </div>
            {detail.customer && <div>Cliente: {detail.customer.name}</div>}
            {detail.vehiclePlate && <div>Placa: <span className="font-mono">{detail.vehiclePlate}</span></div>}
            {detail.driverName && <div>Conductor: {detail.driverName}{detail.contactPhone ? ` · ${detail.contactPhone}` : ''}</div>}
            {detail.expected && <div>Esperado: {detail.expected}</div>}
            {detail.notes && <div className="text-slate-500">Notas: {detail.notes}</div>}
            {(detail.arrivedAt || detail.departedAt) && (
              <div className="text-xs text-slate-500">
                {detail.arrivedAt && <>Llegó: {localTime(detail.arrivedAt)}</>}
                {detail.departedAt && <> · Salió: {localTime(detail.departedAt)}</>}
                {detail.arrivedAt && detail.departedAt && (
                  <>
                    {' '}
                    · En muelle:{' '}
                    {Math.round((new Date(detail.departedAt).getTime() - new Date(detail.arrivedAt).getTime()) / 60000)}{' '}
                    min
                  </>
                )}
              </div>
            )}

            <div className="flex flex-wrap gap-2 pt-2 border-t border-slate-100">
              {detail.status === 'PROGRAMADA' && (
                <button className="btn-primary text-sm" onClick={() => transition.mutate({ id: detail.id, action: 'arrive' })}>
                  <Truck size={14} className="mr-1" /> Llegó
                </button>
              )}
              {(detail.status === 'PROGRAMADA' || detail.status === 'EN_MUELLE') && (
                <>
                  <button className="btn-primary text-sm" onClick={() => transition.mutate({ id: detail.id, action: 'complete' })}>
                    <CheckCircle2 size={14} className="mr-1" /> Completar
                  </button>
                  <button className="btn-secondary text-sm" onClick={() => openEdit(detail)}>
                    <Pencil size={14} className="mr-1" /> Editar
                  </button>
                </>
              )}
              {detail.status === 'PROGRAMADA' && (
                <button className="btn-secondary text-sm" onClick={() => transition.mutate({ id: detail.id, action: 'no-show' })}>
                  <Ban size={14} className="mr-1" /> No show
                </button>
              )}
              {(detail.status === 'PROGRAMADA' || detail.status === 'EN_MUELLE') && (
                <button className="btn-danger text-sm" onClick={() => transition.mutate({ id: detail.id, action: 'cancel' })}>
                  <XCircle size={14} className="mr-1" /> Cancelar
                </button>
              )}
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
