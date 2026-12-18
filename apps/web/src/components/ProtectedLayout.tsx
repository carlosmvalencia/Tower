import { useEffect } from 'react';
import { Link, Navigate, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import clsx from 'clsx';
import { Home, KeyRound, LogOut, MoreHorizontal, Users as UsersIcon } from 'lucide-react';
import { api } from '../lib/api';
import { useAuthStore } from '../lib/auth-store';
import { canAccess, MOBILE_PRIORITY, MODULES } from '../lib/modules';
import { ROLE_LABELS, type User } from '../lib/types';
import { LateCount, useLateReturns } from './LateReturns';
import { PortalLayout } from './PortalLayout';

export function ProtectedLayout() {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const { accessToken, user, setUser, clear } = useAuthStore();

  // Trae los permisos vigentes: si el administrador los cambia, el menú se
  // actualiza sin tener que volver a entrar.
  const me = useQuery({
    queryKey: ['me', accessToken],
    enabled: !!accessToken,
    refetchInterval: 5 * 60_000,
    refetchOnWindowFocus: true,
    queryFn: async () => (await api.get<User>('/users/me')).data,
  });
  useEffect(() => {
    if (me.data) setUser(me.data);
  }, [me.data, setUser]);

  const late = useLateReturns();

  if (!accessToken) return <Navigate to="/login" replace />;
  if (user?.mustChangePassword && pathname !== '/account') return <Navigate to="/account" replace />;
  // El usuario de un cliente solo tiene su inventario y su cuenta.
  if (user?.role === 'CLIENTE') return <PortalLayout />;

  const home = { to: '/', label: 'Inicio', icon: Home };
  const allowed = user?.mustChangePassword
    ? []
    : MODULES.filter((m) => m.key !== 'DASHBOARD' && canAccess(user, m.key));
  const items = [
    home,
    ...allowed,
    ...(user?.role === 'ADMIN' ? [{ to: '/users', label: 'Usuarios', icon: UsersIcon }] : []),
  ];
  const mobileItems = [
    home,
    ...MOBILE_PRIORITY.flatMap((key) => allowed.filter((m) => m.key === key))
      .slice(0, 3)
      .map((m) => ({ ...m, label: m.short ?? m.label })),
    { to: '/more', label: 'Más', icon: MoreHorizontal },
  ];

  // En el celular, si Devoluciones no cabe en la barra, el aviso va en "Más".
  const lateItem = mobileItems.some((i) => i.to === '/returns') ? '/returns' : '/more';

  const logout = async () => {
    try {
      await api.post('/auth/logout');
    } catch {
      // igual cerramos sesión local
    }
    clear();
    navigate('/login', { replace: true });
  };

  return (
    <div className="min-h-screen bg-slate-100">
      {/* ===== Sidebar (desktop) ===== */}
      <aside className="hidden md:flex fixed inset-y-0 left-0 w-60 flex-col bg-brand-900 text-white print:hidden">
        <div className="px-5 py-5 border-b border-white/10">
          <div className="text-2xl font-bold tracking-tight">Tower</div>
          <div className="text-xs text-brand-200">WMS de All-logistics</div>
        </div>
        <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
          {items.map(({ to, label, icon: Icon }) => (
            <NavLink
              key={to}
              to={to}
              end={to === '/'}
              className={({ isActive }) =>
                clsx(
                  'flex items-center gap-3 px-3 py-2 rounded-md text-sm font-medium transition-colors',
                  isActive ? 'bg-brand-700 text-white' : 'text-brand-100 hover:bg-brand-800',
                )
              }
            >
              <Icon size={18} />
              {label}
              {to === '/returns' && <LateCount count={late} className="ml-auto" />}
            </NavLink>
          ))}
        </nav>
        <div className="px-5 py-4 border-t border-white/10">
          <div className="text-sm font-medium truncate">{user?.fullName}</div>
          <div className="text-xs text-brand-300 mb-3">{user ? ROLE_LABELS[user.role] : ''}</div>
          <Link to="/account" className="flex items-center gap-2 text-sm text-brand-200 hover:text-white mb-2">
            <KeyRound size={16} /> Cambiar contraseña
          </Link>
          <button onClick={logout} className="flex items-center gap-2 text-sm text-brand-200 hover:text-white">
            <LogOut size={16} /> Cerrar sesión
          </button>
        </div>
      </aside>

      {/* ===== Header (móvil) ===== */}
      <header className="md:hidden sticky top-0 z-40 bg-brand-900 text-white flex items-center justify-between px-4 h-14 shadow print:hidden">
        <div>
          <span className="text-lg font-bold">Tower</span>
          <span className="ml-2 text-xs text-brand-300">{user?.fullName}</span>
        </div>
        <button onClick={logout} aria-label="Cerrar sesión" className="p-2 text-brand-200 hover:text-white">
          <LogOut size={20} />
        </button>
      </header>

      {/* ===== Contenido ===== */}
      <main className="md:ml-60 px-4 py-5 md:px-8 md:py-7 pb-24 md:pb-7 print:ml-0 print:p-0">
        <Outlet />
      </main>

      {/* ===== Nav inferior (móvil) ===== */}
      <nav
        className="md:hidden fixed bottom-0 inset-x-0 z-40 bg-white border-t border-slate-200 grid print:hidden"
        style={{
          gridTemplateColumns: `repeat(${mobileItems.length}, minmax(0, 1fr))`,
          paddingBottom: 'env(safe-area-inset-bottom)',
        }}
      >
        {mobileItems.map(({ to, label, icon: Icon }) => (
          <NavLink
            key={to}
            to={to}
            end={to === '/'}
            className={({ isActive }) =>
              clsx(
                'flex flex-col items-center justify-center gap-0.5 py-2 text-[11px] font-medium',
                isActive ? 'text-brand-700' : 'text-slate-400',
              )
            }
          >
            <span className="relative">
              <Icon size={22} />
              {to === lateItem && <LateCount count={late} className="absolute -top-1.5 left-3.5" />}
            </span>
            {label}
          </NavLink>
        ))}
      </nav>
    </div>
  );
}
