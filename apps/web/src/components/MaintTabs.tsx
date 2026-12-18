import { NavLink } from 'react-router-dom';
import clsx from 'clsx';

const tabs = [
  { to: '/maintenance', label: 'Mantenimientos', end: true },
  { to: '/maintenance/schedule', label: 'Aseo y cronograma' },
  { to: '/maintenance/checks', label: 'Chequeos preoperativos' },
  { to: '/maintenance/assets', label: 'Equipos' },
];

export function MaintTabs() {
  return (
    <div className="flex gap-1 mb-5 overflow-x-auto">
      {tabs.map((t) => (
        <NavLink
          key={t.to}
          to={t.to}
          end={t.end}
          className={({ isActive }) =>
            clsx(
              'px-3 py-1.5 rounded-md text-sm font-medium whitespace-nowrap',
              isActive ? 'bg-brand-600 text-white' : 'text-slate-600 hover:bg-slate-200',
            )
          }
        >
          {t.label}
        </NavLink>
      ))}
    </div>
  );
}
