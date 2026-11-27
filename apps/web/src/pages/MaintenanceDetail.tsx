import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { ArrowLeft, CheckCircle2, Play, Plus, Trash2 } from 'lucide-react';
import { api } from '../lib/api';
import {
  ASSET_CATEGORY_LABELS,
  MAINTENANCE_STATUS_LABELS,
  MAINTENANCE_TYPE_LABELS,
  type Maintenance,
  type Photo,
} from '../lib/types';
import { useAuthStore } from '../lib/auth-store';
import { Modal } from '../components/Modal';
import { PhotoGallery } from '../components/PhotoGallery';
import { fmtMoney } from '../components/StorageTabs';

interface PartForm {
  name: string;
  quantity: string;
  unitPrice: string;
}

interface CompleteForm {
  completedDate: string;
  atHours: string;
  laborCost: string;
  nextServiceDate: string;
  nextServiceHours: string;
  notes: string;
}

function fmtDate(d?: string | null) {
  return d ? new Date(d).toLocaleDateString('es-CO', { timeZone: 'UTC' }) : '—';
}

function today(): string {
  return new Date().toLocaleDateString('sv-SE');
}

export function MaintenanceDetailPage() {
  const { id } = useParams<{ id: string }>();
  const queryClient = useQueryClient();
  const user = useAuthStore((s) => s.user);
  const canCancel = user?.role === 'ADMIN' || user?.role === 'SUPERVISOR';
  const [completeModal, setCompleteModal] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const { data: m, isLoading } = useQuery({
    queryKey: ['maintenance', id],
    queryFn: async () => (await api.get<Maintenance>(`/maintenance/${id}`)).data,
  });

  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: ['maintenance', id] });
    queryClient.invalidateQueries({ queryKey: ['maintenances'] });
    queryClient.invalidateQueries({ queryKey: ['maintenance-alerts'] });
  };
  const onError = (e: unknown) => {
    const msg = (e as { response?: { data?: { message?: string } } })?.response?.data?.message;
    setActionError(msg ?? 'Ocurrió un error');
  };

  const partForm = useForm<PartForm>({ defaultValues: { name: '', quantity: '1', unitPrice: '' } });
  const completeForm = useForm<CompleteForm>();

  const addPart = useMutation({
    mutationFn: async (v: PartForm) =>
      api.post(`/maintenance/${id}/parts`, {
        name: v.name.trim(),
        quantity: Number(v.quantity),
        unitPrice: Number(v.unitPrice) || 0,
      }),
    onSuccess: () => {
      refresh();
      partForm.reset({ name: '', quantity: '1', unitPrice: '' });
    },
    onError,
  });

  const removePart = useMutation({
    mutationFn: async (partId: string) => api.delete(`/maintenance/${id}/parts/${partId}`),
    onSuccess: refresh,
    onError,
  });

  const start = useMutation({
    mutationFn: async () => api.patch(`/maintenance/${id}`, { status: 'IN_PROGRESS' }),
    onSuccess: refresh,
    onError,
  });

  const complete = useMutation({
    mutationFn: async (v: CompleteForm) =>
      api.post(`/maintenance/${id}/complete`, {
        completedDate: v.completedDate || undefined,
        atHours: v.atHours !== '' ? Number(v.atHours) : undefined,
        laborCost: v.laborCost !== '' ? Number(v.laborCost) : undefined,
        nextServiceDate: v.nextServiceDate || undefined,
        nextServiceHours: v.nextServiceHours !== '' ? Number(v.nextServiceHours) : undefined,
        notes: v.notes.trim() || undefined,
      }),
    onSuccess: () => {
      refresh();
      setCompleteModal(false);
    },
    onError,
  });

  const cancel = useMutation({
    mutationFn: async () => api.post(`/maintenance/${id}/cancel`),
    onSuccess: refresh,
    onError,
  });

  if (isLoading || !m) return <div className="text-slate-500 text-sm">Cargando…</div>;

  const open = m.status === 'SCHEDULED' || m.status === 'IN_PROGRESS';
  const partsTotal = m.parts.reduce((s, p) => s + Number(p.quantity) * Number(p.unitPrice), 0);

  return (
    <div>
      <Link to="/maintenance" className="inline-flex items-center gap-1 text-sm text-brand-700 mb-3">
        <ArrowLeft size={16} /> Mantenimientos
      </Link>

      <div className="flex flex-wrap items-start justify-between gap-3 mb-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">
            <span className="font-mono">{m.code}</span>
            <span className="ml-3 text-lg font-medium text-slate-600">{m.asset?.name}</span>
          </h1>
          <div className="text-sm text-slate-500 mt-1 flex flex-wrap items-center gap-1.5">
            <span className={m.type === 'CORRECTIVE' ? 'badge-red' : 'badge-blue'}>
              {MAINTENANCE_TYPE_LABELS[m.type]}
            </span>
            <span
              className={
                m.status === 'COMPLETED' ? 'badge-green' : m.status === 'CANCELLED' ? 'badge-gray' : m.status === 'IN_PROGRESS' ? 'badge-blue' : 'badge-yellow'
              }
            >
              {MAINTENANCE_STATUS_LABELS[m.status]}
            </span>
            {m.asset && <span>{ASSET_CATEGORY_LABELS[m.asset.category]}</span>}
            {m.providerName && <span>· {m.providerName}</span>}
          </div>
        </div>
        <div className="flex gap-2">
          {m.status === 'SCHEDULED' && (
            <button className="btn-secondary" disabled={start.isPending} onClick={() => start.mutate()}>
              <Play size={15} className="mr-1" /> Iniciar
            </button>
          )}
          {open && (
            <button
              className="btn-primary"
              onClick={() => {
                completeForm.reset({
                  completedDate: today(),
                  atHours: m.asset?.horometer != null ? String(Number(m.asset.horometer)) : '',
                  laborCost: Number(m.laborCost) > 0 ? String(Number(m.laborCost)) : '',
                  nextServiceDate: '',
                  nextServiceHours: '',
                  notes: '',
                });
                setActionError(null);
                setCompleteModal(true);
              }}
            >
              <CheckCircle2 size={16} className="mr-1" /> Completar
            </button>
          )}
          {open && canCancel && (
            <button
              className="btn-danger"
              disabled={cancel.isPending}
              onClick={() => {
                if (window.confirm('¿Anular este mantenimiento?')) cancel.mutate();
              }}
            >
              Anular
            </button>
          )}
        </div>
      </div>

      {actionError && (
        <div className="rounded-md bg-red-50 border border-red-200 text-red-800 text-sm p-3 mb-4">
          {actionError}
          <button className="ml-2 underline" onClick={() => setActionError(null)}>
            cerrar
          </button>
        </div>
      )}

      {/* ---------- Resumen ---------- */}
      <div className="card p-4 mb-4">
        <div className="text-sm text-slate-700">{m.description}</div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-3 text-sm">
          <div>
            <div className="text-xs text-slate-400">Programado</div>
            {fmtDate(m.scheduledDate)}
          </div>
          <div>
            <div className="text-xs text-slate-400">Ejecutado</div>
            {fmtDate(m.completedDate)}
          </div>
          <div>
            <div className="text-xs text-slate-400">Horómetro</div>
            {m.atHours != null ? `${Number(m.atHours).toLocaleString('es-CO')} h` : '—'}
          </div>
          <div>
            <div className="text-xs text-slate-400">Próximo servicio</div>
            {m.nextServiceDate ? fmtDate(m.nextServiceDate) : m.nextServiceHours != null ? `${Number(m.nextServiceHours)} h` : '—'}
          </div>
        </div>
        {m.notes && <div className="text-xs text-slate-500 mt-2">Notas: {m.notes}</div>}
      </div>

      {/* ---------- Costos / repuestos ---------- */}
      <div className="card p-4 mb-4">
        <div className="font-semibold text-sm mb-3">Repuestos e insumos</div>
        {m.parts.length > 0 && (
          <table className="w-full text-sm mb-3">
            <thead>
              <tr className="text-left text-xs text-slate-500 border-b border-slate-200">
                <th className="py-1.5">Descripción</th>
                <th className="py-1.5 text-right">Cant.</th>
                <th className="py-1.5 text-right">Vlr. unitario</th>
                <th className="py-1.5 text-right">Subtotal</th>
                {open && <th />}
              </tr>
            </thead>
            <tbody>
              {m.parts.map((p) => (
                <tr key={p.id} className="border-b border-slate-100">
                  <td className="py-1.5">{p.name}</td>
                  <td className="py-1.5 text-right">{Number(p.quantity)}</td>
                  <td className="py-1.5 text-right">{fmtMoney(Number(p.unitPrice))}</td>
                  <td className="py-1.5 text-right font-medium">{fmtMoney(Number(p.quantity) * Number(p.unitPrice))}</td>
                  {open && (
                    <td className="py-1.5 text-right">
                      <button
                        className="text-slate-400 hover:text-red-600 p-1"
                        onClick={() => removePart.mutate(p.id)}
                        aria-label="Eliminar repuesto"
                      >
                        <Trash2 size={14} />
                      </button>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        )}

        {open && (
          <form
            onSubmit={partForm.handleSubmit((v) => addPart.mutate(v))}
            className="flex flex-col sm:flex-row gap-2 mb-3"
          >
            <input className="input flex-1" placeholder="Repuesto / insumo" {...partForm.register('name', { required: true })} />
            <input className="input sm:w-24" type="number" step="0.01" min={0.01} placeholder="Cant." {...partForm.register('quantity', { required: true })} />
            <input className="input sm:w-32" type="number" step="0.01" min={0} placeholder="Vlr. unit." inputMode="decimal" {...partForm.register('unitPrice')} />
            <button type="submit" className="btn-secondary" disabled={addPart.isPending}>
              <Plus size={15} />
            </button>
          </form>
        )}

        <div className="text-sm text-right space-y-0.5">
          <div>
            Repuestos: <strong>{fmtMoney(partsTotal)}</strong>
          </div>
          <div>
            Mano de obra: <strong>{fmtMoney(Number(m.laborCost))}</strong>
          </div>
          <div className="text-base">
            Total: <strong>{fmtMoney(m.totalCost)}</strong>
          </div>
        </div>
      </div>

      {/* ---------- Fotos ---------- */}
      <div className="card p-4">
        <div className="font-semibold text-sm mb-3">Fotos del trabajo</div>
        <PhotoGallery
          photos={m.photos}
          readonly={!open}
          onUpload={async (file) => {
            const form = new FormData();
            form.append('photo', file);
            await api.post(`/maintenance/${id}/photos`, form, {
              headers: { 'Content-Type': 'multipart/form-data' },
            });
            refresh();
          }}
          onDelete={async (photo: Photo) => {
            await api.delete(`/maintenance/${id}/photos/${photo.id}`);
            refresh();
          }}
        />
      </div>

      {/* ---------- Modal completar ---------- */}
      <Modal open={completeModal} title={`Completar ${m.code}`} onClose={() => setCompleteModal(false)}>
        <form onSubmit={completeForm.handleSubmit((v) => complete.mutate(v))} className="space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="label">Fecha de ejecución *</label>
              <input className="input" type="date" {...completeForm.register('completedDate', { required: true })} />
            </div>
            <div>
              <label className="label">Horómetro (horas)</label>
              <input className="input" type="number" step="0.1" min={0} inputMode="decimal" {...completeForm.register('atHours')} />
              <p className="text-[11px] text-slate-400 mt-1">Actualiza el horómetro del equipo</p>
            </div>
            <div>
              <label className="label">Mano de obra ($)</label>
              <input className="input" type="number" step="0.01" min={0} inputMode="decimal" {...completeForm.register('laborCost')} />
            </div>
          </div>
          <div className="border-t border-slate-100 pt-3">
            <div className="text-sm font-medium mb-2">Próximo mantenimiento (opcional)</div>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="label">Fecha</label>
                <input className="input" type="date" {...completeForm.register('nextServiceDate')} />
                <p className="text-[11px] text-slate-400 mt-1">Si la defines, Tower crea el preventivo programado</p>
              </div>
              <div>
                <label className="label">Horómetro de referencia</label>
                <input className="input" type="number" step="0.1" min={0} inputMode="decimal" {...completeForm.register('nextServiceHours')} />
              </div>
            </div>
          </div>
          <div>
            <label className="label">Notas de cierre</label>
            <textarea className="input" rows={2} {...completeForm.register('notes')} />
          </div>
          {actionError && (
            <div className="rounded-md bg-red-50 border border-red-200 text-red-800 text-sm p-3">{actionError}</div>
          )}
          <div className="flex justify-end gap-2">
            <button type="button" className="btn-secondary" onClick={() => setCompleteModal(false)}>
              Cancelar
            </button>
            <button type="submit" className="btn-primary" disabled={complete.isPending}>
              {complete.isPending ? 'Completando…' : 'Completar mantenimiento'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
