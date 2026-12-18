import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ChevronDown, ChevronRight, Download } from 'lucide-react';
import { api } from '../lib/api';
import { apiError } from '../lib/errors';
import { ENVIRONMENT_LABELS, type Environment, type PortalStockRow } from '../lib/types';
import { EnvironmentBadge } from '../components/EnvironmentBadge';
import { PageHeader } from '../components/PageHeader';
import { downloadFile } from '../components/StorageTabs';
import { ExpiryBadge } from './Inventory';

const ENVIRONMENTS: Environment[] = ['FROZEN', 'REFRIGERATED', 'DRY'];
const qty = (n: number) => n.toLocaleString('es-CO', { maximumFractionDigits: 2 });

/** Portal de clientes: su inventario en All-logistics, solo consulta. */
export function PortalInventoryPage() {
  const [environment, setEnvironment] = useState('');
  const [q, setQ] = useState('');
  const [open, setOpen] = useState<Record<string, boolean>>({});
  const [downloading, setDownloading] = useState(false);
  const [downloadError, setDownloadError] = useState<string | null>(null);

  const me = useQuery({
    queryKey: ['portal', 'me'],
    queryFn: async () => (await api.get<{ customer: { code: string; name: string } }>('/portal/me')).data,
  });
  const { data, error, isLoading, dataUpdatedAt } = useQuery({
    queryKey: ['portal', 'inventory', { environment, q }],
    refetchInterval: 5 * 60_000,
    queryFn: async () =>
      (await api.get<PortalStockRow[]>('/portal/inventory', { params: { environment: environment || undefined, q: q.trim() || undefined } })).data,
  });

  const download = async () => {
    setDownloading(true);
    setDownloadError(null);
    try {
      const day = new Date().toLocaleDateString('sv-SE');
      await downloadFile(api.get('/portal/inventory/export', { responseType: 'blob' }), `inventario-${me.data?.customer.name ?? 'cliente'}-${day}.xlsx`);
    } catch (e) {
      setDownloadError(apiError(e, 'No se pudo descargar el Excel'));
    } finally {
      setDownloading(false);
    }
  };

  const filtered = !!environment || !!q.trim();

  return (
    <div>
      <PageHeader
        title="Mi inventario"
        subtitle={me.data ? `${me.data.customer.name} · existencias en las bodegas de All-logistics` : 'Existencias en las bodegas de All-logistics'}
        actions={
          <button className="btn-secondary whitespace-nowrap" onClick={download} disabled={downloading}>
            <Download size={16} className="mr-1" /> {downloading ? 'Preparando…' : 'Excel'}
          </button>
        }
      />

      <div className="flex flex-col sm:flex-row gap-3 mb-4">
        <input className="input sm:max-w-xs" placeholder="Buscar producto o código…" value={q} onChange={(e) => setQ(e.target.value)} />
        <select className="input sm:max-w-[200px]" value={environment} onChange={(e) => setEnvironment(e.target.value)} aria-label="Bodega">
          <option value="">Todas las bodegas</option>
          {ENVIRONMENTS.map((env) => (
            <option key={env} value={env}>
              {ENVIRONMENT_LABELS[env]}
            </option>
          ))}
        </select>
      </div>

      {downloadError && (
        <div role="alert" className="rounded-md bg-red-50 border border-red-200 text-red-800 text-sm p-3 mb-4">
          {downloadError}
        </div>
      )}
      {error && <div role="alert" className="text-sm text-red-700">{apiError(error, 'No se pudo cargar el inventario')}</div>}
      {isLoading && <div className="text-slate-500 text-sm">Cargando inventario…</div>}

      {data && data.length > 0 && (
        <p className="text-xs text-slate-500 mb-3">
          {data.length} {data.length === 1 ? 'producto' : 'productos'} con existencias · actualizado a las{' '}
          {new Date(dataUpdatedAt).toLocaleTimeString('es-CO', { hour: 'numeric', minute: '2-digit' })} · toca un producto para ver sus lotes
        </p>
      )}

      <div className="space-y-2">
        {data?.map(({ product, total, lots }) => {
          const isOpen = open[product.id] ?? false;
          return (
            <div key={product.id} className="card">
              <button
                className="w-full flex items-center justify-between gap-3 p-4 text-left"
                aria-expanded={isOpen}
                onClick={() => setOpen((s) => ({ ...s, [product.id]: !isOpen }))}
              >
                <div className="flex items-center gap-2 min-w-0">
                  {isOpen ? <ChevronDown size={16} className="shrink-0" /> : <ChevronRight size={16} className="shrink-0" />}
                  <div className="min-w-0">
                    <div className="font-medium truncate">{product.name}</div>
                    <div className="text-xs text-slate-500 truncate">
                      <span className="font-mono">{product.code}</span> · {lots.length} {lots.length === 1 ? 'lote' : 'lotes'}
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-3 shrink-0">
                  <span className="hidden sm:inline">
                    <EnvironmentBadge environment={product.environment} />
                  </span>
                  <div className="text-lg font-bold text-slate-900">
                    {qty(total)} <span className="text-xs font-normal text-slate-500">{product.unit}</span>
                  </div>
                </div>
              </button>
              {isOpen && (
                <div className="border-t border-slate-100 px-4 py-3 space-y-2">
                  <div className="sm:hidden">
                    <EnvironmentBadge environment={product.environment} />
                  </div>
                  {lots.map((lot) => (
                    <div key={lot.lotCode} className="flex flex-wrap items-center justify-between gap-2 text-sm">
                      <div className="font-mono text-xs">Lote {lot.lotCode}</div>
                      <ExpiryBadge expiryDate={lot.expiryDate} />
                      <div className="font-semibold">
                        {qty(lot.available)} {product.unit}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          );
        })}
        {data?.length === 0 && (
          <div className="text-center text-slate-500 py-10">
            {filtered ? 'Ningún producto coincide con la búsqueda' : 'Por ahora no tienes mercancía almacenada con nosotros'}
          </div>
        )}
      </div>
    </div>
  );
}
