import { ModuleList } from '../components/ModuleList';
import { PageHeader } from '../components/PageHeader';

/** Menú "Más" del celular: entradas que no caben en la barra inferior. */
export function MorePage() {
  return (
    <div>
      <PageHeader title="Más" />
      <ModuleList />
    </div>
  );
}
