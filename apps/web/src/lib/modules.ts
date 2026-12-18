import {
  ArrowLeftRight,
  Boxes,
  Building2,
  CalendarClock,
  FileUp,
  Forklift,
  Home,
  Package,
  PackageMinus,
  PackagePlus,
  Settings,
  SlidersHorizontal,
  Undo2,
  Warehouse,
  Wrench,
} from 'lucide-react';
import { useAuthStore } from './auth-store';
import type { SystemModule, User } from './types';

export interface ModuleInfo {
  key: SystemModule;
  to: string;
  label: string;
  /** Nombre corto para la barra inferior del celular. */
  short?: string;
  icon: typeof Home;
}

/** Módulos que se habilitan por usuario, en el orden del menú. */
export const MODULES: ModuleInfo[] = [
  { key: 'DASHBOARD', to: '/', label: 'Tablero operativo', icon: Home },
  { key: 'APPOINTMENTS', to: '/appointments', label: 'Citas de muelle', short: 'Citas', icon: CalendarClock },
  { key: 'RECEIPTS', to: '/receipts', label: 'Entradas (EM)', short: 'Entradas', icon: PackagePlus },
  { key: 'DISPATCHES', to: '/dispatches', label: 'Salidas (SM)', short: 'Salidas', icon: PackageMinus },
  { key: 'CROSSDOCK', to: '/crossdock', label: 'Cross-dock', icon: ArrowLeftRight },
  { key: 'RETURNS', to: '/returns', label: 'Devoluciones (DV)', short: 'Devoluciones', icon: Undo2 },
  { key: 'FORKLIFT_TASKS', to: '/forklift-tasks', label: 'Tareas de montacargas', short: 'Tareas', icon: Forklift },
  { key: 'STORAGE', to: '/storage', label: 'Almacenaje', icon: Warehouse },
  { key: 'MAINTENANCE', to: '/maintenance', label: 'Mantenimiento', short: 'Mantenim.', icon: Wrench },
  { key: 'INVENTORY', to: '/inventory', label: 'Inventario', icon: Boxes },
  { key: 'ADJUSTMENTS', to: '/adjustments', label: 'Ajustes (AJ)', short: 'Ajustes', icon: SlidersHorizontal },
  { key: 'CUSTOMERS', to: '/customers', label: 'Clientes', icon: Building2 },
  { key: 'PRODUCTS', to: '/products', label: 'Productos', icon: Package },
  { key: 'IMPORT', to: '/import', label: 'Importación masiva', short: 'Importación', icon: FileUp },
  { key: 'SETTINGS', to: '/settings', label: 'Configuración', short: 'Config.', icon: Settings },
];

/** Para la barra del celular: los primeros que el usuario tenga. */
export const MOBILE_PRIORITY: SystemModule[] = ['RECEIPTS', 'DISPATCHES', 'CROSSDOCK', 'RETURNS', 'APPOINTMENTS', 'MAINTENANCE', 'FORKLIFT_TASKS'];

/** Solo decide qué se muestra; quien protege los datos es la API. */
export function canAccess(user: User | null, module: SystemModule): boolean {
  if (!user) return false;
  // Una sesión guardada antes de existir los permisos no trae la lista: se refresca al entrar.
  return user.role === 'ADMIN' || !user.modules || user.modules.includes(module);
}

export function useCan(): (module: SystemModule) => boolean {
  const user = useAuthStore((s) => s.user);
  return (module) => canAccess(user, module);
}
