import { useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, BatteryMedium, Wrench } from 'lucide-react';
import { api } from '../lib/api';
import type { PreOpCheck, PreOpCheckItem } from '../lib/types';
import { PhotoGallery } from '../components/PhotoGallery';

export function PreOpCheckDetailPage() {
  const { id } = useParams<{ id: string }>();
  const queryClient = useQueryClient();
  const [actionError, setActionError] = useState<string | null>(null);

  const { data: check, isLoading } = useQuery({
    queryKey: ['preop-check', id],
    queryFn: async () => (await api.get<PreOpCheck>(`/preop-checks/${id}`)).data,
  });

  const groups = useMemo(() => {
    const map = new Map<string, PreOpCheckItem[]>();
    for (const item of check?.items ?? []) {
      map.set(item.group, [...(map.get(item.group) ?? []), item]);
    }
    return [...map.entries()];
  }, [check?.items]);

  const refresh = () => queryClient.invalidateQueries({ queryKey: ['preop-check', id] });

  const createCorrective = useMutation({
    mutationFn: async () =>
      (await api.post<{ maintenanceId: string; code: string }>(`/preop-checks/${id}/create-corrective`)).data,
    onSuccess: refresh,
    onError: (e: unknown) => {
      const msg = (e as { response?: { data?: { message?: string } } })?.response?.data?.message;
      setActionError(msg ?? 'No se pudo crear el correctivo');
    },
  });

  if (isLoading || !check) return <div className="text-slate-500 text-sm">Cargando…</div>;

  return (
    <div className="max-w-2xl">
      <Link to="/maintenance/checks" className="inline-flex items-center gap-1 text-sm text-brand-700 mb-3">
        <ArrowLeft size={16} /> Chequeos
      </Link>

      <div className="flex flex-wrap items-start justify-between gap-3 mb-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">
            <span className="font-mono">{check.code}</span>
            <span className="ml-3 text-lg font-medium text-slate-600">{check.asset?.name}</span>
          </h1>
          <div className="text-sm text-slate-500 mt-1 flex flex-wrap items-center gap-x-3 gap-y-1">
            <span className={check.status === 'APTO' ? 'badge-green' : 'badge-red'}>
              {check.status === 'APTO' ? 'APTO PARA OPERAR' : 'NO APTO'}
            </span>
            <span>
              {new Date(check.checkedAt).toLocaleString('es-CO', { dateStyle: 'long', timeStyle: 'short' })}
            </span>
            <span>Operador: {check.operatorName}</span>
          </div>
        </div>
        {check.status === 'NO_APTO' &&
          (check.maintenanceId ? (
            <Link to={`/maintenance/${check.maintenanceId}`} className="btn-secondary">
              <Wrench size={15} className="mr-1" /> Ver correctivo
            </Link>
          ) : (
            <button className="btn-danger" disabled={createCorrective.isPending} onClick={() => createCorrective.mutate()}>
              <Wrench size={15} className="mr-1" />
              {createCorrective.isPending ? 'Creando…' : 'Crear correctivo con las fallas'}
            </button>
          ))}
      </div>

      {actionError && (
        <div className="rounded-md bg-red-50 border border-red-200 text-red-800 text-sm p-3 mb-4">{actionError}</div>
      )}

      {/* ---------- Lecturas ---------- */}
      <div className="card p-4 mb-4 grid grid-cols-3 gap-3 text-sm">
        <div>
          <div className="text-xs text-slate-400">Horómetro</div>
          {check.horometer != null ? `${Number(check.horometer).toLocaleString('es-CO')} h` : '—'}
        </div>
        <div>
          <div className="text-xs text-slate-400 flex items-center gap-1">
            <BatteryMedium size={13} /> Batería
          </div>
          {check.batteryPct != null ? `${check.batteryPct}%` : '—'}
        </div>
        <div>
          <div className="text-xs text-slate-400">Códigos de error</div>
          {check.errorCodes ? <span className="text-red-700 font-mono">{check.errorCodes}</span> : 'Ninguno'}
        </div>
      </div>

      {/* ---------- Ítems ---------- */}
      {groups.map(([group, items]) => (
        <div key={group} className="card p-4 mb-4">
          <div className="font-semibold text-sm mb-2">{group}</div>
          <div className="space-y-1.5">
            {items.map((item) => (
              <div key={item.id} className="flex items-start justify-between gap-3 text-sm border-t border-slate-50 pt-1.5 first:border-0 first:pt-0">
                <div className={item.result === 'FAIL' ? 'text-red-800' : ''}>
                  {item.label}
                  {item.observation && (
                    <div className="text-xs text-red-700 mt-0.5">↳ {item.observation}</div>
                  )}
                </div>
                <span
                  className={
                    item.result === 'OK' ? 'badge-green' : item.result === 'FAIL' ? 'badge-red' : 'badge-gray'
                  }
                >
                  {item.result === 'OK' ? 'OK' : item.result === 'FAIL' ? 'MAL' : 'N/A'}
                </span>
              </div>
            ))}
          </div>
        </div>
      ))}

      {check.notes && <div className="card p-4 mb-4 text-sm text-slate-600">Notas: {check.notes}</div>}

      {/* ---------- Fotos ---------- */}
      <div className="card p-4">
        <div className="font-semibold text-sm mb-3">Fotos (evidencia de fallas)</div>
        <PhotoGallery
          photos={check.photos}
          onUpload={async (file) => {
            const form = new FormData();
            form.append('photo', file);
            await api.post(`/preop-checks/${id}/photos`, form, {
              headers: { 'Content-Type': 'multipart/form-data' },
            });
            refresh();
          }}
        />
      </div>
    </div>
  );
}
