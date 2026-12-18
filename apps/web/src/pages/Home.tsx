import { useAuthStore } from '../lib/auth-store';
import { useCan } from '../lib/modules';
import { LateReturnsBanner } from '../components/LateReturns';
import { MyRoutinesBanner } from '../components/MyRoutinesBanner';
import { ModuleList } from '../components/ModuleList';
import { PageHeader } from '../components/PageHeader';
import { DashboardPage } from './Dashboard';

/** Inicio: el tablero, o los accesos directos de quien no lo tiene habilitado. */
export function HomePage() {
  const can = useCan();
  const name = useAuthStore((s) => s.user?.fullName.split(' ')[0]);
  if (can('DASHBOARD')) {
    return (
      <>
        <LateReturnsBanner />
        <MyRoutinesBanner />
        <DashboardPage />
      </>
    );
  }
  return (
    <div className="max-w-xl">
      <PageHeader title={`Hola, ${name}`} subtitle="¿Qué vas a hacer?" />
      <LateReturnsBanner />
        <MyRoutinesBanner />
      <ModuleList />
    </div>
  );
}
