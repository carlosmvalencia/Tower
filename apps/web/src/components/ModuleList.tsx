import { Link } from 'react-router-dom';
import { ChevronRight, KeyRound, Users } from 'lucide-react';
import { useAuthStore } from '../lib/auth-store';
import { MODULES, useCan } from '../lib/modules';
import { LateCount, useLateReturns } from './LateReturns';

/** Accesos a los módulos del usuario: menú "Más" e inicio de quien no ve el tablero. */
export function ModuleList() {
  const role = useAuthStore((s) => s.user?.role);
  const can = useCan();
  const late = useLateReturns();
  const items = [
    ...MODULES.filter((m) => m.key !== 'DASHBOARD' && can(m.key)),
    ...(role === 'ADMIN' ? [{ to: '/users', label: 'Usuarios', icon: Users }] : []),
    { to: '/account', label: 'Mi cuenta y contraseña', icon: KeyRound },
  ];
  return (
    <div className="card divide-y divide-slate-100">
      {items.map(({ to, label, icon: Icon }) => (
        <Link key={to} to={to} className="flex items-center justify-between px-4 py-3.5 hover:bg-slate-50">
          <span className="flex items-center gap-3 font-medium text-slate-700">
            <Icon size={20} className="text-brand-600" /> {label}
            {to === '/returns' && <LateCount count={late} />}
          </span>
          <ChevronRight size={18} className="text-slate-300" />
        </Link>
      ))}
    </div>
  );
}
