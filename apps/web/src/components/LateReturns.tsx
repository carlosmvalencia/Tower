import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { AlertTriangle, ChevronRight } from 'lucide-react';
import { api } from '../lib/api';
import { useAuthStore } from '../lib/auth-store';
import { canAccess } from '../lib/modules';

/** Devoluciones en mora: se reportaron en Sandor antes de hoy y no han llegado. */
export function useLateReturns(): number {
  const { user, accessToken } = useAuthStore();
  const { data } = useQuery({
    queryKey: ['expected-returns', 'late'],
    enabled: !!accessToken && !!user && !user.mustChangePassword && canAccess(user, 'RETURNS'),
    refetchInterval: 60_000,
    queryFn: async () => (await api.get<{ count: number }>('/expected-returns/late')).data.count,
  });
  return data ?? 0;
}

export function lateText(days: number): string {
  return `${days} ${days === 1 ? 'día' : 'días'}`;
}

/** Número rojo para el menú. */
export function LateCount({ count, className = '' }: { count: number; className?: string }) {
  if (count === 0) return null;
  return (
    <span
      className={`bg-red-600 text-white rounded-full min-w-[20px] h-5 px-1.5 text-xs font-semibold inline-flex items-center justify-center ${className}`}
      aria-label={`${count} en mora`}
    >
      {count}
    </span>
  );
}

/** Aviso del inicio. */
export function LateReturnsBanner() {
  const count = useLateReturns();
  if (count === 0) return null;
  return (
    <Link
      to="/returns"
      className="flex items-center gap-3 rounded-md bg-red-50 border border-red-300 text-red-900 p-3 mb-5 hover:bg-red-100"
    >
      <AlertTriangle size={20} className="text-red-600 shrink-0" />
      <span className="flex-1 text-sm">
        <strong>{count === 1 ? '1 devolución en mora.' : `${count} devoluciones en mora.`}</strong> Debían volver a bodega el
        mismo día en que se reportaron.
      </span>
      <ChevronRight size={18} className="shrink-0" />
    </Link>
  );
}
