import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { Pencil, Plus } from 'lucide-react';
import { api } from '../lib/api';
import {
  ASSET_CATEGORY_LABELS,
  MAINTENANCE_TYPE_LABELS,
  type Asset,
  type AssetCategory,
  type Paginated,
} from '../lib/types';
import { PageHeader } from '../components/PageHeader';
import { Modal } from '../components/Modal';
import { Pagination } from '../components/Pagination';
import { MaintTabs } from '../components/MaintTabs';

interface FormValues {
  name: string;
  category: AssetCategory;
  brand: string;
  model: string;
  serial: string;
  horometer: string;
  location: string;
  notes: string;
  isActive: boolean;
}

const emptyForm: FormValues = {
  name: '',
  category: 'MONTACARGAS',
  brand: '',
  model: '',
  serial: '',
  horometer: '',
  location: '',
  notes: '',
  isActive: true,
};

function fmtDate(d?: string | null) {
  return d ? new Date(d).toLocaleDateString('es-CO', { timeZone: 'UTC' }) : null;
}

export function AssetsPage() {
  const queryClient = useQueryClient();
  const [page, setPage] = useState(1);
  const [q, setQ] = useState('');
  const [category, setCategory] = useState('');
  const [editing, setEditing] = useState<Asset | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const { data, isLoading } = useQuery({
    queryKey: ['assets', { page, q, category }],
    queryFn: async () =>
      (
        await api.get<Paginated<Asset>>('/maintenance/assets', {
          params: { page, pageSize: 20, q: q || undefined, category: category || undefined },
        })
      ).data,
  });

  const { register, handleSubmit, reset, formState: { errors } } = useForm<FormValues>({ defaultValues: emptyForm });

  const openCreate = () => {
    setEditing(null);
    reset(emptyForm);
    setFormError(null);
    setModalOpen(true);
  };

  const openEdit = (a: Asset) => {
    setEditing(a);
    reset({
      name: a.name,
      category: a.category,
      brand: a.brand ?? '',
      model: a.model ?? '',
      serial: a.serial ?? '',
      horometer: a.horometer != null ? String(Number(a.horometer)) : '',
      location: a.location ?? '',
      notes: a.notes ?? '',
      isActive: a.isActive,
    });
    setFormError(null);
    setModalOpen(true);
  };

  const save = useMutation({
    mutationFn: async (values: FormValues) => {
      const payload = {
        name: values.name.trim(),
        category: values.category,
        brand: values.brand.trim() || undefined,
        model: values.model.trim() || undefined,
        serial: values.serial.trim() || undefined,
        horometer: values.horometer !== '' ? Number(values.horometer) : undefined,
        location: values.location.trim() || undefined,
        notes: values.notes.trim() || undefined,
        ...(editing ? { isActive: values.isActive } : {}),
      };
      if (editing) return api.patch(`/maintenance/assets/${editing.id}`, payload);
      return api.post('/maintenance/assets', payload);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['assets'] });
      setModalOpen(false);
    },
    onError: (e: unknown) => {
      const msg = (e as { response?: { data?: { message?: string } } })?.response?.data?.message;
      setFormError(msg ?? 'No se pudo guardar');
    },
  });

  return (
    <div>
      <PageHeader
        title="Mantenimiento"
        subtitle="Equipos y activos del CEDI"
        actions={
          <button className="btn-primary" onClick={openCreate}>
            <Plus size={16} className="mr-1" /> Equipo
          </button>
        }
      />
      <MaintTabs />

      <div className="flex flex-col sm:flex-row gap-3 mb-4">
        <input
          className="input sm:max-w-xs"
          placeholder="Buscar por nombre, marca, serie, ubicación…"
          value={q}
          onChange={(e) => {
            setQ(e.target.value);
            setPage(1);
          }}
        />
        <select
          className="input sm:max-w-[200px]"
          value={category}
          onChange={(e) => {
            setCategory(e.target.value);
            setPage(1);
          }}
        >
          <option value="">Todas las categorías</option>
          {Object.entries(ASSET_CATEGORY_LABELS).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
      </div>

      {isLoading && <div className="text-slate-500 text-sm">Cargando…</div>}

      <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
        {data?.items.map((a) => (
          <div key={a.id} className="card p-4 relative">
            <button
              className="absolute top-3 right-3 btn-secondary"
              onClick={() => openEdit(a)}
              aria-label={`Editar ${a.name}`}
            >
              <Pencil size={13} />
            </button>
            <div className="pr-10">
              <div className="font-medium">{a.name}</div>
              <div className="text-xs text-slate-500 mt-0.5">
                <span className="font-mono">{a.code}</span> · {ASSET_CATEGORY_LABELS[a.category]}
                {!a.isActive && <span className="badge-gray ml-1">Inactivo</span>}
              </div>
              <div className="text-xs text-slate-500 mt-1">
                {[a.brand, a.model].filter(Boolean).join(' ') || '—'}
                {a.location ? ` · ${a.location}` : ''}
              </div>
              <div className="text-xs mt-2 flex flex-wrap gap-x-3 gap-y-1">
                {a.horometer != null && (
                  <span className="text-slate-600">
                    Horómetro: <strong>{Number(a.horometer).toLocaleString('es-CO')} h</strong>
                  </span>
                )}
                <span className="text-slate-600">{a._count?.maintenances ?? 0} mantenimiento(s)</span>
              </div>
              {a.nextMaintenance && (
                <div className="mt-2 text-xs">
                  <span
                    className={
                      a.nextMaintenance.scheduledDate && new Date(a.nextMaintenance.scheduledDate) < new Date()
                        ? 'badge-red'
                        : 'badge-yellow'
                    }
                  >
                    {MAINTENANCE_TYPE_LABELS[a.nextMaintenance.type]}{' '}
                    {fmtDate(a.nextMaintenance.scheduledDate) ?? 'sin fecha'}
                  </span>
                </div>
              )}
            </div>
          </div>
        ))}
        {data && data.items.length === 0 && (
          <div className="col-span-full text-center text-slate-400 py-10">Sin equipos — crea el primero</div>
        )}
      </div>

      {data && <Pagination page={data.page} totalPages={data.totalPages} total={data.total} onChange={setPage} />}

      <Modal open={modalOpen} title={editing ? `Editar ${editing.code}` : 'Nuevo equipo'} onClose={() => setModalOpen(false)}>
        <form onSubmit={handleSubmit((v) => save.mutate(v))} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <label className="label">Nombre *</label>
              <input className="input" placeholder="Ej: Montacargas Toyota 2.5T" {...register('name', { required: 'Requerido' })} />
              {errors.name && <p className="text-xs text-red-600 mt-1">{errors.name.message}</p>}
            </div>
            <div>
              <label className="label">Categoría *</label>
              <select className="input" {...register('category')}>
                {Object.entries(ASSET_CATEGORY_LABELS).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="label">Ubicación</label>
              <input className="input" placeholder="Ej: Cuarto congelado 1" {...register('location')} />
            </div>
            <div>
              <label className="label">Marca</label>
              <input className="input" {...register('brand')} />
            </div>
            <div>
              <label className="label">Modelo</label>
              <input className="input" {...register('model')} />
            </div>
            <div>
              <label className="label">Serie</label>
              <input className="input" {...register('serial')} />
            </div>
            <div>
              <label className="label">Horómetro (horas)</label>
              <input className="input" type="number" step="0.1" min={0} inputMode="decimal" {...register('horometer')} />
            </div>
          </div>
          <div>
            <label className="label">Notas</label>
            <textarea className="input" rows={2} {...register('notes')} />
          </div>
          {editing && (
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" {...register('isActive')} /> Equipo activo
            </label>
          )}
          {formError && (
            <div className="rounded-md bg-red-50 border border-red-200 text-red-800 text-sm p-3">{formError}</div>
          )}
          <div className="flex justify-end gap-2">
            <button type="button" className="btn-secondary" onClick={() => setModalOpen(false)}>
              Cancelar
            </button>
            <button type="submit" className="btn-primary" disabled={save.isPending}>
              {save.isPending ? 'Guardando…' : 'Guardar'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
