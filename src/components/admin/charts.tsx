'use client';

/**
 * Gráfico de barras de una sola serie (sin leyenda), con tooltip por barra y tabla para lectores de pantalla.
 * Colores validados contra fondo claro (#FFFFFF) y oscuro (#0F172A).
 */
import { useState } from 'react';
import { cx } from './ui';

export interface BarDatum {
  /** Etiqueta del eje (corta): "Lun", "12" */
  label: string;
  /** Texto del tooltip: "Lunes 7 de diciembre" */
  title: string;
  value: number;
  highlight?: boolean;
}

const SERIES = {
  purple: 'bg-[#7E5CAD] dark:bg-[#9B7BC8]',
  teal: 'bg-[#2A9D8F] dark:bg-[#2A9D8F]',
};

/** Máximo "redondo" para el eje, con la línea del medio en un valor exacto: 5 → 6, 7 → 8, 430 → 500 */
function niceMax(value: number): number {
  if (value <= 0) return 4;
  const exponent = Math.pow(10, Math.floor(Math.log10(value)));
  const fraction = value / exponent;
  const nice = fraction <= 1 ? 1 : fraction <= 2 ? 2 : fraction <= 4 ? 4 : fraction <= 5 ? 5 : fraction <= 8 ? 8 : 10;
  let max = nice * exponent;
  if (Number.isInteger(value)) {
    if (max < 4) max = 4;
    if (!Number.isInteger(max / 2)) max += 1;
  }
  return max;
}

export function BarChart({
  data,
  color,
  format,
  axisFormat = format,
  height = 180,
  caption,
}: {
  data: BarDatum[];
  color: keyof typeof SERIES;
  format: (value: number) => string;
  axisFormat?: (value: number) => string;
  height?: number;
  caption: string;
}) {
  const [active, setActive] = useState<number | null>(null);
  const max = niceMax(Math.max(...data.map((d) => d.value), 0));
  const ticks = [max, max / 2, 0];
  // Con muchas barras se muestran menos etiquetas para que no choquen
  const labelEvery = data.length > 16 ? Math.ceil(data.length / 8) : 1;

  return (
    <figure className="w-full">
      <div className="flex gap-2">
        {/* Eje Y */}
        <div className="relative w-11 shrink-0 text-right text-[11px] tabular-nums text-slate-500 dark:text-slate-400" style={{ height }}>
          {ticks.map((tick, i) => (
            <span key={i} className="absolute right-0 -translate-y-1/2" style={{ top: `${(i / (ticks.length - 1)) * 100}%` }}>
              {axisFormat(tick)}
            </span>
          ))}
        </div>

        <div className="relative min-w-0 flex-1">
          {/* Cuadrícula (muy tenue) */}
          <div className="pointer-events-none absolute inset-x-0 top-0" style={{ height }} aria-hidden>
            {ticks.map((_, i) => (
              <div
                key={i}
                className={cx(
                  'absolute inset-x-0 border-t',
                  i === ticks.length - 1 ? 'border-slate-300 dark:border-slate-600' : 'border-slate-100 dark:border-slate-800'
                )}
                style={{ top: `${(i / (ticks.length - 1)) * 100}%` }}
              />
            ))}
          </div>

          {/* Barras */}
          <div className={cx('relative flex items-end', data.length > 16 ? 'gap-0.5' : 'gap-1.5 sm:gap-3')} style={{ height }} aria-hidden>
            {data.map((d, i) => {
              const pct = max > 0 ? (d.value / max) * 100 : 0;
              return (
                <div
                  key={i}
                  className="relative flex h-full min-w-0 flex-1 cursor-default items-end justify-center"
                  onMouseEnter={() => setActive(i)}
                  onMouseLeave={() => setActive(null)}
                  onTouchStart={() => setActive(i)}
                >
                  <div
                    className={cx(
                      'w-full max-w-[24px] rounded-t transition-opacity',
                      SERIES[color],
                      active !== null && active !== i ? 'opacity-50' : 'opacity-100'
                    )}
                    style={{ height: d.value > 0 ? `max(${pct}%, 3px)` : 0 }}
                  />
                  {active === i && (
                    <div className="pointer-events-none absolute bottom-full z-10 mb-1 whitespace-nowrap rounded-lg bg-slate-900 px-2.5 py-1.5 text-xs text-white shadow-lg dark:bg-slate-100 dark:text-slate-900"
                      style={{ bottom: `calc(${Math.min(pct, 100)}% + 6px)`, left: '50%', transform: `translateX(${i < data.length / 4 ? '-20%' : i > (data.length * 3) / 4 ? '-80%' : '-50%'})` }}
                    >
                      <span className="block font-medium opacity-80">{d.title}</span>
                      <span className="block text-sm font-semibold tabular-nums">{format(d.value)}</span>
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {/* Eje X */}
          <div className={cx('mt-1.5 flex', data.length > 16 ? 'gap-0.5' : 'gap-1.5 sm:gap-3')} aria-hidden>
            {data.map((d, i) => (
              <span
                key={i}
                className={cx(
                  'min-w-0 flex-1 truncate text-center text-[11px]',
                  d.highlight ? 'font-semibold text-slate-900 dark:text-white' : 'text-slate-500 dark:text-slate-400'
                )}
              >
                {i % labelEvery === 0 || d.highlight ? d.label : ''}
              </span>
            ))}
          </div>
        </div>
      </div>

      {/* Tabla equivalente para lectores de pantalla */}
      <table className="sr-only">
        <caption>{caption}</caption>
        <tbody>
          {data.map((d, i) => (
            <tr key={i}>
              <th scope="row">{d.title}</th>
              <td>{format(d.value)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </figure>
  );
}
