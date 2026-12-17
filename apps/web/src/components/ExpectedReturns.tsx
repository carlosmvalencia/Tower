import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import clsx from 'clsx';
import { AlertTriangle, Truck } from 'lucide-react';
import { api } from '../lib/api';
import { useAuthStore } from '../lib/auth-store';
import { apiError } from '../lib/errors';
import { ENVIRONMENT_LABELS, type ExpectedReturn } from '../lib/types';
import { lateText } from './LateReturns';
import { Modal } from './Modal';

const dateTime = (iso: string) => new Date(iso).toLocaleString('es-CO', { dateStyle: 'medium', timeStyle: 'short' });

export function expectedSummary(e: ExpectedReturn): string {
  return [
    e.partial ? 'Entrega parcial' : 'Rechazada',
    e.environment && ENVIRONMENT_LABELS[e.environment],
    `la guía llevaba ${e.guideUnits.toLocaleString('es-CO')} und`,
  ]
    .filter(Boolean)
    .join(' · ');
}

/** Lo que los clientes rechazaron en ruta (Sandor) y bodega aún no recibe. */
export function ExpectedReturns() {
  const queryClient = useQueryClient();
  const role = useAuthStore((s) => s.user?.role);
  const [discarding, setDiscarding] = useState<ExpectedReturn | null>(null);
  const [note, setNote] = useState('');

  const { data, error } = useQuery({
    queryKey: ['expected-returns'],
    refetchInterval: 60_000,
    queryFn: async () => (await api.get<ExpectedReturn[]>('/expected-returns')).data,
  });

  const discard = useMutation({
    mutationFn: async (id: string) => api.post(`/expected-returns/${id}/discard`, { note }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['expected-returns'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      setDiscarding(null);
    },
  });

  if (error) {
    return (
      <div role="alert" className="text-sm text-red-700 mb-4">
        {apiError(error, 'No se pudieron cargar las devoluciones en camino')}
      </div>
    );
  }
  if (!data?.length) return null;
  const late = data.filter((e) => e.daysLate).length;

  return (
    <section aria-label="En camino" className="mb-6">
      <h2 className="text-sm font-semibold text-slate-700 mb-2 flex items-center gap-2">
        <Truck size={16} /> En camino desde Sandor, por recibir ({data.length})
      </h2>
      {late > 0 && (
        <div role="alert" className="flex items-center gap-2 rounded-md bg-red-50 border border-red-300 text-red-900 text-sm p-3 mb-3">
          <AlertTriangle size={18} className="text-red-600 shrink-0" />
          <span>
            <strong>{late} en mora.</strong> Debían volver a bodega el mismo día en que se reportaron.
          </span>
        </div>
      )}
      <div className="space-y-3">
        {data.map((e) => (
          <div
            key={e.id}
            className={clsx('card p-4 flex flex-wrap items-start gap-3', e.daysLate && 'border-l-4 border-l-red-600')}
          >
            {e.photoUrl && (
              <a href={e.photoUrl} target="_blank" rel="noreferrer" className="shrink-0">
                <img
                  src={e.photoUrl}
                  alt={`Foto de la guía ${e.guide}`}
                  className="w-16 h-16 object-cover rounded-md border border-slate-200"
                />
              </a>
            )}
            <div className="flex-1 min-w-[200px]">
              <div className="font-medium">
                Guía {e.guide} · {e.customer?.name ?? e.customerName}
                {e.daysLate ? (
                  <span className="badge-red ml-2 whitespace-nowrap">En mora: {lateText(e.daysLate)}</span>
                ) : (
                  <span className="badge-blue ml-2 whitespace-nowrap">Debe llegar hoy</span>
                )}
                {!e.customer && <span className="badge-yellow ml-2">Cliente por asignar</span>}
              </div>
              <div className="text-sm text-slate-700">{expectedSummary(e)}</div>
              <div className="text-sm text-slate-700">Motivo: {e.reasonText}</div>
              <div className="text-xs text-slate-500 mt-1">
                {[dateTime(e.occurredAt), e.pointName, e.driverName, e.vehiclePlate].filter(Boolean).join(' · ')}
              </div>
            </div>
            <div className="flex gap-2 w-full sm:w-auto">
              {role !== 'OPERARIO' && (
                <button
                  className="btn-secondary flex-1 whitespace-nowrap"
                  onClick={() => {
                    setNote('');
                    discard.reset();
                    setDiscarding(e);
                  }}
                >
                  No llegó
                </button>
              )}
              <Link to={`/returns/new?expected=${e.id}`} className="btn-primary flex-1 whitespace-nowrap">
                Recibir
              </Link>
            </div>
          </div>
        ))}
      </div>

      <Modal
        open={!!discarding}
        title={`No llegó la guía ${discarding?.guide}`}
        onClose={() => setDiscarding(null)}
        size="sm"
      >
        <form
          className="space-y-4"
          onSubmit={(ev) => {
            ev.preventDefault();
            discard.mutate(discarding!.id);
          }}
        >
          <p className="text-sm text-slate-600">
            Úsalo cuando el vehículo volvió sin esta mercancía. Sale de la lista y queda guardado con tu nombre.
          </p>
          <div>
            <label className="label" htmlFor="discard-note">¿Qué pasó? *</label>
            <textarea
              id="discard-note"
              className="input"
              rows={2}
              required
              minLength={3}
              maxLength={500}
              value={note}
              onChange={(ev) => setNote(ev.target.value)}
            />
          </div>
          {discard.error && (
            <div role="alert" className="rounded-md bg-red-50 border border-red-200 text-red-800 text-sm p-3">
              {apiError(discard.error, 'No se pudo guardar')}
            </div>
          )}
          <div className="flex justify-end gap-2">
            <button type="button" className="btn-secondary" onClick={() => setDiscarding(null)}>
              Cancelar
            </button>
            <button type="submit" className="btn-danger" disabled={discard.isPending}>
              {discard.isPending ? 'Guardando…' : 'Confirmar que no llegó'}
            </button>
          </div>
        </form>
      </Modal>
    </section>
  );
}
