import { supabaseAdmin } from './supabaseAdmin';
import { logger } from './logger';
import { BUSINESS_CONFIG } from '../config/business';
import {
  addDays,
  blocksForDate,
  clinicDateOf,
  clinicIso,
  dayRange,
  isClosedDate,
  minutesOf,
  todayInClinic,
} from './schedule';

/** Estados que ocupan el horario. */
export const ACTIVE_STATUSES = ['PENDING', 'CONFIRMED', 'AWAITING_TRANSFER'];

interface TimeRange {
  start_at: string;
  end_at: string;
}

async function fetchOverlapping(table: 'appointments' | 'blocked_slots', from: string, to: string): Promise<TimeRange[]> {
  let query = supabaseAdmin
    .from(table)
    .select('start_at, end_at')
    .lt('start_at', to)
    .gt('end_at', from);

  if (table === 'appointments') {
    query = query.in('status', ACTIVE_STATUSES);
  }

  const { data, error } = await query;
  if (error) {
    logger.error({ error, table }, 'Error fetching busy ranges');
    throw error;
  }
  return data ?? [];
}

/**
 * Turnos libres de un día (YYYY-MM-DD, calendario de Ambato) para un servicio.
 * Devuelve instantes ISO con zona de Ambato, p. ej. "2026-12-15T16:00:00-05:00".
 */
export async function getAvailableSlots(date: string, serviceId: string): Promise<string[]> {
  const today = todayInClinic();
  if (date < today || date > addDays(today, BUSINESS_CONFIG.maximumAdvanceBooking)) return [];
  if (isClosedDate(date)) return [];

  const blocks = blocksForDate(date);
  if (blocks.length === 0) return [];

  const { data: service, error: serviceError } = await supabaseAdmin
    .from('services')
    .select('duration_minutes')
    .eq('id', serviceId)
    .eq('is_active', true)
    .maybeSingle();

  if (serviceError) {
    logger.error({ serviceId, error: serviceError }, 'Error fetching service');
    throw serviceError;
  }
  if (!service) return [];

  const duration: number = service.duration_minutes;
  const { from, to } = dayRange(date);
  const [appointments, blocked] = await Promise.all([
    fetchOverlapping('appointments', from, to),
    fetchOverlapping('blocked_slots', from, to),
  ]);

  const taken = [...appointments, ...blocked].map((range) => [
    Date.parse(range.start_at),
    Date.parse(range.end_at),
  ]);
  const earliest = Date.now() + BUSINESS_CONFIG.minimumAdvanceBooking * 60 * 60 * 1000;

  const slots = new Set<string>();
  for (const block of blocks) {
    const blockEnd = minutesOf(block.end);
    for (let minute = minutesOf(block.start); minute + duration <= blockEnd; minute += BUSINESS_CONFIG.slotDuration) {
      const iso = clinicIso(date, minute);
      const start = Date.parse(iso);
      const end = start + duration * 60 * 1000;
      if (start < earliest) continue;
      if (taken.some(([takenStart, takenEnd]) => start < takenEnd && end > takenStart)) continue;
      slots.add(iso);
    }
  }

  return Array.from(slots).sort();
}

/** true si `startAt` es uno de los turnos libres de ese día para ese servicio. */
export async function isSlotBookable(startAt: string, serviceId: string): Promise<boolean> {
  const requested = Date.parse(startAt);
  if (Number.isNaN(requested)) return false;
  const slots = await getAvailableSlots(clinicDateOf(startAt), serviceId);
  return slots.some((slot) => Date.parse(slot) === requested);
}

/**
 * Comprobación simple de solapamiento (la usa el flujo antiguo con PayPal en /api/appointments).
 */
export async function isSlotAvailable(startAt: string, durationMinutes: number): Promise<boolean> {
  const start = new Date(startAt).toISOString();
  const end = new Date(Date.parse(startAt) + durationMinutes * 60000).toISOString();
  const [appointments, blocked] = await Promise.all([
    fetchOverlapping('appointments', start, end),
    fetchOverlapping('blocked_slots', start, end),
  ]);
  return appointments.length === 0 && blocked.length === 0;
}
