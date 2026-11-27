import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useMutation, useQuery } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { AlertTriangle, CalendarClock, Plus } from 'lucide-react';
import { api } from '../lib/api';
import {
  ASSET_CATEGORY_LABELS,
  MAINTENANCE_STATUS_LABELS,
  MAINTENANCE_TYPE_LABELS,
  type AssetRef,
  type Maintenance,
  type MaintenanceAlerts,
  type MaintenanceStatus,
  type MaintenanceType,
  type Paginated,
} from '../lib/types';
import { PageHeader } from '../components/PageHeader';
import { Modal } from '../components/Modal';
import { Pagination } from '../components/Pagination';
import { MaintTabs } from '../components/MaintTabs';
import { fmtMoney } from '../components/StorageTabs';

const statusBadge: Record<MaintenanceStatus, string> = {
  SCHEDULED: 'badge-yellow',
  IN_PROGRESS: 'badge-blue',
  COMPLETED: 'badge-green',
  CANCELLED: 'badge-gray',
};

interface FormValues {
  assetId: string;
  type: MaintenanceType;
  scheduledDate: string;
  description: string;
  providerName: string;
}

function fmtDate(d?: string | null) {
  return d ? new Date(d).toLocaleDateString('es-CO', { timeZone: 'UTC' }) : '—';
}

export function MaintenancesPage() {
  const navigate = useNavigate();
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const assets = useQuery({
    queryKey: ['assets', 'options'],
    queryFn: async () => (await api.get<AssetRef[]>('/maintenance/assets/options')).data,
  });

  const alerts = useQuery({
    queryKey: ['maintenance-alerts'],
    queryFn: async () => (await api.get<MaintenanceAlerts>('/maintenance/alerts')).data,
  });

  const { data, isLoading } = useQuery({
    queryKey: ['maintenances', { page, status }],
    queryFn: async () =>
      (
        await api.get<Paginated<Maintenance>>('/maintenance', {
          params: { page, pageSize: 20, status: status || undefined },
        })
      ).data,
  });

  const { register, handleSubmit, reset, formState: { errors } } = useForm<FormValues>({
    defaultValues: { assetId: '', type: 'PREVENTIVE', scheduledDate: '', description: '', providerName: '' },
  });

  const create = useMutation({
    mutationFn: async (values: FormValues) =>
      (
        await api.post<Maintenance>('/maintenance', {
          assetId: values.assetId,
          type: values.type,
          scheduledDate: values.scheduledDate || undefined,
          description: values.description.trim(),
          providerName: values.providerName.trim() || undefined,
        })
      ).data,
    onSuccess: (m) => {
      setModalOpen(false);
      navigate(`/maintenance/${m.id}`);
    },
    onError: (e: unknown) => {
      const msg = (e as { response?: { data?: { message?: string } } })?.response?.data?.message;
      setFormError(msg ?? 'No se pudo crear el mantenimiento');
    },
  });

  return (
    <div>
      <PageHeader
        title="Mantenimiento"
        subtitle="Preventivos y correctivos del CEDI y sus equipos"
        actions={
          <button
            className="btn-primary"
            onClick={() => {
              reset({ assetId: '', type: 'PREVENTIVE', scheduledDate: '', description: '', providerName: '' });
              setFormError(null);
              setModalOpen(true);
            }}
          >
            <Plus size={16} className="mr-1" /> Nuevo
          </button>
        }
      />
      <MaintTabs />

      {/* ---------- Alertas ---------- */}
      {alerts.data && (alerts.data.overdue.length > 0 || alerts.data.upcoming.length > 0) && (
        <div className="space-y-2 mb-5">
          {alerts.data.overdue.map((m) => (
            <Link
              key={m.id}
              to={`/maintenance/${m.id}`}
              className="flex items-center gap-2 rounded-md bg-red-50 border border-red-200 text-red-800 text-sm p-3 hover:bg-red-100"
            >
              <AlertTriangle size={16} className="shrink-0" />
              <span>
                <strong>Vencido:</strong> {m.asset?.name} — {m.description}{' '}
                <span className="font-mono text-xs">({fmtDate(m.scheduledDate)})</span>
              </span>
            </Link>
          ))}
          {alerts.data.upcoming.map((m) => (
            <Link
              key={m.id}
              to={`/maintenance/${m.id}`}
              className="flex items-center gap-2 rounded-md bg-amber-50 border border-amber-200 text-amber-800 text-sm p-3 hover:bg-amber-100"
            >
              <CalendarClock size={16} className="shrink-0" />
              <span>
                <strong>Próximo:</strong> {m.asset?.name} — {m.description}{' '}
                <span className="font-mono text-xs">({fmtDate(m.scheduledDate)})</span>
              </span>
            </Link>
          ))}
        </div>
      )}

      <select
        className="input max-w-[220px] mb-4"
        value={status}
        onChange={(e) => {
          setStatus(e.target.value);
          setPage(1);
        }}
      >
        <option value="">Todos los estados</option>
        {Object.entries(MAINTENANCE_STATUS_LABELS).map(([value, label]) => (
          <option key={value} value={value}>
            {label}
          </option>
        ))}
      </select>

      {isLoading && <div className="text-slate-500 text-sm">Cargando…</div>}

      <div className="space-y-3">
        {data?.items.map((m) => (
          <Link key={m.id} to={`/maintenance/${m.id}`} className="card block p-4 hover:border-brand-400">
            <div className="flex items-center justify-between gap-2">
              <div className="font-medium">
                <span className="font-mono text-sm mr-2">{m.code}</span>
                {m.asset?.name}
              </div>
              <div className="flex gap-1.5">
                <span className={m.type === 'CORRECTIVE' ? 'badge-red' : 'badge-blue'}>
                  {MAINTENANCE_TYPE_LABELS[m.type]}
                </span>
                <span className={statusBadge[m.status]}>{MAINTENANCE_STATUS_LABELS[m.status]}</span>
              </div>
            </div>
            <div className="text-sm text-slate-600 mt-1">{m.description}</div>
            <div className="text-xs text-slate-500 mt-1">
              {m.status === 'COMPLETED'
                ? `Ejecutado ${fmtDate(m.completedDate)}`
                : `Programado ${fmtDate(m.scheduledDate)}`}
              {m.providerName && ` · ${m.providerName}`}
              {m.totalCost > 0 && ` · ${fmtMoney(m.totalCost)}`}
              {m.asset && ` · ${ASSET_CATEGORY_LABELS[m.asset.category]}`}
            </div>
          </Link>
        ))}
        {data && data.items.length === 0 && (
          <div className="text-center text-slate-400 py-10">Sin mantenimientos</div>
        )}
      </div>

      {data && <Pagination page={data.page} totalPages={data.totalPages} total={data.total} onChange={setPage} />}

      <Modal open={modalOpen} title="Nuevo mantenimiento" onClose={() => setModalOpen(false)} size="sm">
        <form onSubmit={handleSubmit((v) => create.mutate(v))} className="space-y-4">
          <div>
            <label className="label">Equipo *</label>
            <select className="input" {...register('assetId', { required: 'Requerido' })}>
              <option value="">Selecciona…</option>
              {assets.data?.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name} ({ASSET_CATEGORY_LABELS[a.category]})
                </option>
              ))}
            </select>
            {errors.assetId && <p className="text-xs text-red-600 mt-1">{errors.assetId.message}</p>}
            {assets.data?.length === 0 && (
              <p className="text-xs text-amber-700 mt-1">No hay equipos — créalos primero en la pestaña Equipos</p>
            )}
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="label">Tipo *</label>
              <select className="input" {...register('type')}>
                <option value="PREVENTIVE">Preventivo</option>
                <option value="CORRECTIVE">Correctivo</option>
              </select>
            </div>
            <div>
              <label className="label">Fecha programada</label>
              <input className="input" type="date" {...register('scheduledDate')} />
            </div>
          </div>
          <div>
            <label className="label">Descripción *</label>
            <input
              className="input"
              placeholder="Ej: cambio de aceite hidráulico y filtros"
              {...register('description', { required: 'Requerido' })}
            />
            {errors.description && <p className="text-xs text-red-600 mt-1">{errors.description.message}</p>}
          </div>
          <div>
            <label className="label">Proveedor / técnico</label>
            <input className="input" {...register('providerName')} />
          </div>
          {formError && (
            <div className="rounded-md bg-red-50 border border-red-200 text-red-800 text-sm p-3">{formError}</div>
          )}
          <div className="flex justify-end gap-2">
            <button type="button" className="btn-secondary" onClick={() => setModalOpen(false)}>
              Cancelar
            </button>
            <button type="submit" className="btn-primary" disabled={create.isPending}>
              {create.isPending ? 'Creando…' : 'Crear'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
