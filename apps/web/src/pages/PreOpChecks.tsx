import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { BatteryMedium, Plus } from 'lucide-react';
import { api } from '../lib/api';
import type { AssetRef, Paginated, PreOpCheck } from '../lib/types';
import { PageHeader } from '../components/PageHeader';
import { Pagination } from '../components/Pagination';
import { MaintTabs } from '../components/MaintTabs';

export function PreOpChecksPage() {
  const [page, setPage] = useState(1);
  const [assetId, setAssetId] = useState('');

  const assets = useQuery({
    queryKey: ['assets', 'options'],
    queryFn: async () => (await api.get<AssetRef[]>('/maintenance/assets/options')).data,
  });

  const { data, isLoading } = useQuery({
    queryKey: ['preop-checks', { page, assetId }],
    queryFn: async () =>
      (
        await api.get<Paginated<PreOpCheck>>('/preop-checks', {
          params: { page, pageSize: 20, assetId: assetId || undefined },
        })
      ).data,
  });

  return (
    <div>
      <PageHeader
        title="Mantenimiento"
        subtitle="Chequeos preoperativos — inspección diaria antes de operar (OSHA 1910.178)"
        actions={
          <Link to="/maintenance/checks/new" className="btn-primary">
            <Plus size={16} className="mr-1" /> Nuevo chequeo
          </Link>
        }
      />
      <MaintTabs />

      <select
        className="input max-w-[260px] mb-4"
        value={assetId}
        onChange={(e) => {
          setAssetId(e.target.value);
          setPage(1);
        }}
      >
        <option value="">Todos los equipos</option>
        {assets.data?.map((a) => (
          <option key={a.id} value={a.id}>
            {a.name}
          </option>
        ))}
      </select>

      {isLoading && <div className="text-slate-500 text-sm">Cargando…</div>}

      <div className="space-y-3">
        {data?.items.map((c) => (
          <Link key={c.id} to={`/maintenance/checks/${c.id}`} className="card block p-4 hover:border-brand-400">
            <div className="flex items-center justify-between gap-2">
              <div className="font-medium">
                <span className="font-mono text-sm mr-2">{c.code}</span>
                {c.asset?.name}
              </div>
              <span className={c.status === 'APTO' ? 'badge-green' : 'badge-red'}>
                {c.status === 'APTO' ? 'APTO' : `NO APTO (${c.failCount ?? 0} falla(s))`}
              </span>
            </div>
            <div className="text-xs text-slate-500 mt-1 flex flex-wrap gap-x-3 gap-y-1">
              <span>
                {new Date(c.checkedAt).toLocaleString('es-CO', { dateStyle: 'medium', timeStyle: 'short' })}
              </span>
              <span>Operador: {c.operatorName}</span>
              {c.batteryPct != null && (
                <span className="inline-flex items-center gap-1">
                  <BatteryMedium size={13} /> {c.batteryPct}%
                </span>
              )}
              {c.horometer != null && <span>{Number(c.horometer).toLocaleString('es-CO')} h</span>}
              {c.errorCodes && <span className="text-red-700">Códigos: {c.errorCodes}</span>}
            </div>
          </Link>
        ))}
        {data && data.items.length === 0 && (
          <div className="text-center text-slate-400 py-10">Sin chequeos registrados</div>
        )}
      </div>

      {data && <Pagination page={data.page} totalPages={data.totalPages} total={data.total} onChange={setPage} />}
    </div>
  );
}
