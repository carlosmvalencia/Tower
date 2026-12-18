import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ChevronRight, SprayCan } from 'lucide-react';
import { api } from '../lib/api';
import { useAuthStore } from '../lib/auth-store';
import { canAccess } from '../lib/modules';
import type { RoutineSummary } from '../lib/types';

/** Aviso del inicio: tareas de aseo o preventivo de esta persona para hoy (y atrasadas). */
export function MyRoutinesBanner() {
  const { user, accessToken } = useAuthStore();
  const { data } = useQuery({
    queryKey: ['routines', 'summary'],
    enabled: !!accessToken && !!user && !user.mustChangePassword && canAccess(user, 'MAINTENANCE'),
    refetchInterval: 5 * 60_000,
    queryFn: async () => (await api.get<RoutineSummary>('/routines/summary')).data,
  });
  const count = data?.mine ?? 0;
  if (count === 0) return null;
  return (
    <Link
      to="/maintenance/schedule"
      className="flex items-center gap-3 rounded-md bg-cyan-50 border border-cyan-300 text-cyan-900 p-3 mb-5 hover:bg-cyan-100"
    >
      <SprayCan size={20} className="text-cyan-700 shrink-0" />
      <span className="flex-1 text-sm">
        <strong>{count === 1 ? 'Tienes 1 tarea' : `Tienes ${count} tareas`}</strong> de aseo o mantenimiento para hoy.
      </span>
      <ChevronRight size={18} className="shrink-0" />
    </Link>
  );
}
