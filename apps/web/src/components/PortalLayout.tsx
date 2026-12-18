import { Link, Navigate, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { KeyRound, LogOut } from 'lucide-react';
import { api } from '../lib/api';
import { useAuthStore } from '../lib/auth-store';
import { PortalInventoryPage } from '../pages/PortalInventory';

/**
 * Lo que ve el usuario de un cliente: su inventario y su cuenta, nada más.
 * La API igual le niega cualquier otra consulta.
 */
export function PortalLayout() {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const { user, clear } = useAuthStore();

  if (pathname !== '/' && pathname !== '/account') return <Navigate to="/" replace />;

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
      <header className="sticky top-0 z-40 bg-brand-900 text-white shadow print:hidden">
        <div className="max-w-5xl mx-auto flex items-center justify-between gap-3 px-4 h-14">
          <Link to="/" className="min-w-0">
            <span className="text-lg font-bold">Tower</span>
            <span className="ml-2 text-xs text-brand-200 truncate">All-logistics · {user?.customer?.name ?? user?.fullName}</span>
          </Link>
          <div className="flex items-center gap-1 shrink-0">
            <Link to="/account" aria-label="Cambiar contraseña" className="p-2 text-brand-200 hover:text-white flex items-center gap-2 text-sm">
              <KeyRound size={18} /> <span className="hidden sm:inline">Contraseña</span>
            </Link>
            <button onClick={logout} aria-label="Cerrar sesión" className="p-2 text-brand-200 hover:text-white flex items-center gap-2 text-sm">
              <LogOut size={18} /> <span className="hidden sm:inline">Salir</span>
            </button>
          </div>
        </div>
      </header>
      <main className="max-w-5xl mx-auto px-4 py-5 md:py-7">{pathname === '/account' ? <Outlet /> : <PortalInventoryPage />}</main>
    </div>
  );
}
