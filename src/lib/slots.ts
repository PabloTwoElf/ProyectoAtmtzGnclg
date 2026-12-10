/**
 * Turnos libres de un día. Función pura (sin base de datos) para poder probarla y reutilizarla.
 */
import { BUSINESS_CONFIG } from '../config/business';
import { addDays, blocksForDate, clinicIso, isClosedDate, minutesOf, todayInClinic } from './schedule';

export interface BusyRange {
  start: number;
  end: number;
}

export interface SlotOptions {
  /** YYYY-MM-DD (calendario de Ambato) */
  date: string;
  durationMinutes: number;
  busy: BusyRange[];
  nowMs: number;
  /** Para el panel: sin anticipación mínima ni límite de días; solo se ocultan las horas que ya pasaron */
  forStaff?: boolean;
}

/** Instantes ISO con zona de Ambato, p. ej. "2026-12-15T16:00:00-05:00". */
export function computeSlots({ date, durationMinutes, busy, nowMs, forStaff = false }: SlotOptions): string[] {
  const today = todayInClinic(nowMs);
  if (date < today) return [];
  if (!forStaff && (date > addDays(today, BUSINESS_CONFIG.maximumAdvanceBooking) || isClosedDate(date))) return [];

  const blocks = blocksForDate(date);
  const earliest = forStaff ? nowMs : nowMs + BUSINESS_CONFIG.minimumAdvanceBooking * 60 * 60 * 1000;
  const slots = new Set<string>();

  for (const block of blocks) {
    const blockEnd = minutesOf(block.end);
    for (let minute = minutesOf(block.start); minute + durationMinutes <= blockEnd; minute += BUSINESS_CONFIG.slotDuration) {
      const iso = clinicIso(date, minute);
      const start = Date.parse(iso);
      const end = start + durationMinutes * 60000;
      if (start < earliest) continue;
      if (busy.some((range) => start < range.end && end > range.start)) continue;
      slots.add(iso);
    }
  }
  return Array.from(slots).sort();
}
