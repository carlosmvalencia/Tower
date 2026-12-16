import { useState } from 'react';
import clsx from 'clsx';

export interface DailyPoint {
  date: string; // AAAA-MM-DD
  value: number | null; // null = sin medición ese día
  detail?: string;
}

interface Props {
  title: string;
  subtitle?: string;
  data: DailyPoint[];
  format?: (v: number) => string;
  empty: string;
}

const PLOT_PX = 150;

const dayLabel = (date: string, options: Intl.DateTimeFormatOptions) =>
  new Date(`${date}T00:00:00Z`).toLocaleDateString('es-CO', { timeZone: 'UTC', ...options });

/** Marcas del eje en números limpios (1, 2, 5 × 10ⁿ), siempre enteros. */
function axisTicks(max: number): number[] {
  const rough = Math.max(max, 1) / 4;
  const power = 10 ** Math.floor(Math.log10(rough));
  const step = Math.max(1, [1, 2, 5, 10].map((m) => m * power).find((s) => s >= rough)!);
  const ticks = [0];
  while (ticks[ticks.length - 1] < max) ticks.push(ticks[ticks.length - 1] + step);
  if (ticks.length === 1) ticks.push(step);
  return ticks;
}

/** Columnas por día, una sola serie. Los valores exactos también están en la tabla del tablero. */
export function DailyBars({ title, subtitle, data, format = (v) => v.toLocaleString('es-CO'), empty }: Props) {
  const [active, setActive] = useState<number | null>(null);
  const values = data.map((d) => d.value ?? 0);
  const max = Math.max(...values, 0);
  const ticks = axisTicks(max);
  const top = ticks[ticks.length - 1];
  const peak = values.indexOf(max);
  const labelEvery = Math.ceil(data.length / 7);
  const point = active != null ? data[active] : undefined;

  return (
    <figure className="card p-4 min-w-0">
      <figcaption className="mb-3">
        <div className="font-semibold text-sm text-slate-900">{title}</div>
        {subtitle && <div className="text-xs text-slate-500">{subtitle}</div>}
      </figcaption>

      {max === 0 ? (
        <div className="flex items-center justify-center text-sm text-slate-500 text-center px-4" style={{ height: PLOT_PX + 44 }}>
          {empty}
        </div>
      ) : (
        <div className="flex gap-2 pt-5">
          <div className="relative w-8 shrink-0 text-[11px] text-slate-500 tabular-nums" style={{ height: PLOT_PX }} aria-hidden>
            {ticks.map((t) => (
              <span key={t} className="absolute right-0 translate-y-1/2" style={{ bottom: (t / top) * PLOT_PX }}>
                {t.toLocaleString('es-CO')}
              </span>
            ))}
          </div>

          <div className="relative flex-1 min-w-0" onPointerLeave={() => setActive(null)}>
            <div className="absolute inset-x-0 top-0" style={{ height: PLOT_PX }} aria-hidden>
              {ticks.map((t) => (
                <div key={t} className="absolute inset-x-0 border-t border-slate-200" style={{ bottom: (t / top) * PLOT_PX }} />
              ))}
            </div>

            <div className="relative flex">
              {data.map((d, i) => {
                const height = ((d.value ?? 0) / top) * PLOT_PX;
                const showValue = !!d.value && active == null && (data.length <= 7 || i === peak);
                return (
                  <div
                    key={d.date}
                    className="flex-1 min-w-0"
                    onPointerEnter={() => setActive(i)}
                    onPointerDown={() => setActive(i)}
                  >
                    <div className="relative flex items-end justify-center px-px" style={{ height: PLOT_PX }}>
                      <div
                        className={clsx('w-full max-w-[24px] rounded-t', active === i ? 'bg-brand-700' : 'bg-brand-600')}
                        style={{ height }}
                      />
                      {showValue && (
                        <span
                          className="absolute left-1/2 -translate-x-1/2 text-[11px] font-medium text-slate-700 whitespace-nowrap"
                          style={{ bottom: height + 3 }}
                        >
                          {format(d.value!)}
                        </span>
                      )}
                    </div>
                    <div className="h-5 mt-1.5 relative text-[11px] text-slate-500" aria-hidden>
                      {i % labelEvery === 0 && (
                        <span className="absolute left-1/2 -translate-x-1/2 whitespace-nowrap">
                          {dayLabel(d.date, data.length <= 7 ? { weekday: 'short', day: 'numeric' } : { day: 'numeric', month: 'short' })}
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            {point && (
              <div
                className={clsx(
                  'absolute z-10 pointer-events-none rounded-md bg-slate-900 text-white px-2.5 py-1.5 text-xs shadow-lg whitespace-nowrap',
                  active! > data.length / 2 ? '-translate-x-full' : '',
                )}
                style={{ left: `${((active! + 0.5) / data.length) * 100}%`, top: -12 }}
              >
                <div className="font-semibold text-sm">{point.value == null ? 'Sin medición' : format(point.value)}</div>
                <div className="text-slate-300">{dayLabel(point.date, { weekday: 'long', day: 'numeric', month: 'long' })}</div>
                {point.detail && <div className="text-slate-300">{point.detail}</div>}
              </div>
            )}
          </div>
        </div>
      )}
    </figure>
  );
}
