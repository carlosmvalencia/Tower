import { useState } from 'react';
import { Link } from 'react-router-dom';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { Plus } from 'lucide-react';
import { api } from '../lib/api';
import { apiError } from '../lib/errors';
import {
  ENVIRONMENT_LABELS,
  RETURN_REASON_LABELS,
  RETURN_STATUS_LABELS,
  type CustomerOption,
  type Paginated,
  type ReturnSummary,
} from '../lib/types';
import { ExpectedReturns } from '../components/ExpectedReturns';
import { lateText } from '../components/LateReturns';
import { PageHeader } from '../components/PageHeader';
import { Pagination } from '../components/Pagination';
import { ReturnStatusBadge } from '../components/ReturnStatusBadge';

const noFilters = { q: '', customerId: '', status: '', reason: '', from: '', to: '' };

export function ReturnsPage() {
  const [page, setPage] = useState(1);
  const [filters, setFilters] = useState(noFilters);
  const set = (key: keyof typeof noFilters) => (e: { target: { value: string } }) => {
    setFilters((f) => ({ ...f, [key]: e.target.value }));
    setPage(1);
  };

  const customers = useQuery({
    queryKey: ['customers', 'options'],
    queryFn: async () => (await api.get<CustomerOption[]>('/customers/options')).data,
  });

  const { data, error, isLoading } = useQuery({
    queryKey: ['returns', { page, ...filters }],
    placeholderData: keepPreviousData,
    queryFn: async () => {
      const active = Object.fromEntries(Object.entries(filters).filter(([, v]) => v));
      return (await api.get<Paginated<ReturnSummary>>('/returns', { params: { page, pageSize: 20, ...active } })).data;
    },
  });

  return (
    <div>
      <PageHeader
        title="Devoluciones"
        subtitle="Mercancía que regresa a bodega y qué se hizo con ella"
        actions={
          <Link to="/returns/new" className="btn-primary whitespace-nowrap">
            <Plus size={16} className="mr-1" /> Nueva
          </Link>
        }
      />

      <ExpectedReturns />

      <div className="grid grid-cols-2 lg:grid-cols-5 gap-2 mb-4">
        <input
          className="input col-span-2"
          placeholder="Código, producto, lote, remisión, placa…"
          aria-label="Buscar"
          value={filters.q}
          onChange={set('q')}
        />
        <select className="input col-span-2 lg:col-span-1" aria-label="Cliente" value={filters.customerId} onChange={set('customerId')}>
          <option value="">Todos los clientes</option>
          {customers.data?.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
        <select className="input" aria-label="Estado" value={filters.status} onChange={set('status')}>
          <option value="">Todos los estados</option>
          {Object.entries(RETURN_STATUS_LABELS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
        </select>
        <select className="input" aria-label="Motivo" value={filters.reason} onChange={set('reason')}>
          <option value="">Todos los motivos</option>
          {Object.entries(RETURN_REASON_LABELS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
        </select>
        <div className="col-span-2 lg:col-span-5 flex items-center gap-2 text-sm text-slate-600">
          Entre
          <input type="date" className="input min-w-0 flex-1 sm:flex-none sm:w-[150px] px-2" aria-label="Ingresadas desde" value={filters.from} onChange={set('from')} />
          y
          <input type="date" className="input min-w-0 flex-1 sm:flex-none sm:w-[150px] px-2" aria-label="Ingresadas hasta" value={filters.to} onChange={set('to')} />
        </div>
      </div>

      {isLoading && <div className="text-slate-500 text-sm">Cargando…</div>}
      {error && (
        <div role="alert" className="text-sm text-red-700">
          {apiError(error, 'No se pudieron cargar las devoluciones')}
        </div>
      )}

      <div className="space-y-3">
        {data?.items.map((r) => (
          <Link key={r.id} to={`/returns/${r.id}`} className="card block p-4 hover:border-brand-400">
            <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-1">
              <div className="font-medium min-w-0">
                <span className="font-mono text-sm mr-2">{r.code}</span>
                {r.customer.name}
                {r.site && <span className="text-slate-500 font-normal"> · {r.site.name}</span>}
              </div>
              <div className="flex flex-wrap gap-1">
                {!!r.daysLate && <span className="badge-red whitespace-nowrap">Llegó con {lateText(r.daysLate)} de mora</span>}
                <ReturnStatusBadge status={r.status} />
              </div>
            </div>
            <div className="text-sm text-slate-700 mt-1">{r.product}</div>
            <div className="text-xs text-slate-500 mt-1">
              {[
                new Date(r.receivedAt).toLocaleString('es-CO', { dateStyle: 'medium', timeStyle: 'short' }),
                RETURN_REASON_LABELS[r.reason],
                quantity(r),
                ENVIRONMENT_LABELS[r.environment],
                r.productTempC != null && `${Number(r.productTempC).toLocaleString('es-CO')} °C`,
              ]
                .filter(Boolean)
                .join(' · ')}
            </div>
          </Link>
        ))}
        {data?.items.length === 0 && (
          <div className="text-center text-slate-500 py-10">
            {Object.values(filters).some(Boolean)
              ? 'Ninguna devolución coincide con los filtros'
              : 'Aún no hay devoluciones registradas'}
          </div>
        )}
      </div>

      {data && <Pagination page={data.page} totalPages={data.totalPages} total={data.total} onChange={setPage} />}
    </div>
  );
}

export function quantity(r: { boxes: number; units: number }): string {
  const n = (v: number) => v.toLocaleString('es-CO');
  return [
    r.boxes > 0 && `${n(r.boxes)} ${r.boxes === 1 ? 'caja' : 'cajas'}`,
    r.units > 0 && `${n(r.units)} und`,
  ]
    .filter(Boolean)
    .join(' + ');
}
