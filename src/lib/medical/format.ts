/** Formatos para mostrar (siempre en hora de Ambato). */
import { CLINIC_TZ, clinicDateOf } from '../schedule';

const usd = new Intl.NumberFormat('es-EC', { style: 'currency', currency: 'USD', minimumFractionDigits: 2 });

/** "$ 1.250,00" */
export function formatUsd(amount: number): string {
  return usd.format(amount || 0);
}

/** Monto compacto para ejes y tarjetas: $980 · $1,2 mil */
export function formatUsdCompact(amount: number): string {
  if (Math.abs(amount) >= 1000) return `$${(amount / 1000).toLocaleString('es-EC', { maximumFractionDigits: 1 })} mil`;
  return `$${Math.round(amount).toLocaleString('es-EC')}`;
}

export function fullName(p: { firstName: string; lastName: string } | null | undefined): string {
  return p ? `${p.firstName} ${p.lastName}`.replace(/\s+/g, ' ').trim() : '';
}

export function initials(name: string): string {
  const parts = name.trim().split(/\s+/);
  return ((parts[0]?.[0] ?? '') + (parts.length > 2 ? parts[2]?.[0] ?? '' : parts[1]?.[0] ?? '')).toUpperCase();
}

function noon(date: string) {
  return new Date(`${date}T12:00:00-05:00`);
}

/** Día del calendario de Ambato: "2026-12-10" tal cual; un instante ISO se convierte a la hora de Ecuador. */
function dayOf(value: string): string {
  return value.length > 10 ? clinicDateOf(value) : value;
}

/** "10 dic 2026" */
export function formatDateShort(date: string | null | undefined): string {
  if (!date) return '—';
  return noon(dayOf(date))
    .toLocaleDateString('es-EC', { day: 'numeric', month: 'short', year: 'numeric', timeZone: CLINIC_TZ })
    .replace('.', '');
}

/** "10 de diciembre de 2026" */
export function formatDateFull(date: string | null | undefined): string {
  if (!date) return '—';
  return noon(dayOf(date)).toLocaleDateString('es-EC', { day: 'numeric', month: 'long', year: 'numeric', timeZone: CLINIC_TZ });
}

/** "10 dic 2026, 16:30" (instante ISO) */
export function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return '—';
  const time = new Date(iso).toLocaleTimeString('es-EC', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: CLINIC_TZ });
  return `${formatDateShort(clinicDateOf(iso))}, ${time}`;
}

/** "Hace 3 días", "Hoy", "En 5 días" */
export function relativeDays(fromToday: number): string {
  if (fromToday === 0) return 'Hoy';
  if (fromToday === 1) return 'Mañana';
  if (fromToday === -1) return 'Ayer';
  return fromToday > 0 ? `En ${fromToday} días` : `Hace ${-fromToday} días`;
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / 1024 / 1024).toLocaleString('es-EC', { maximumFractionDigits: 1 })} MB`;
}

/** Folio con ceros: R-000045 */
export function folio(prefix: string, n: number): string {
  return `${prefix}-${String(n).padStart(6, '0')}`;
}
