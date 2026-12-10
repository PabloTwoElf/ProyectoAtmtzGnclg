/**
 * Horario del consultorio, derivado de OFFICE_HOURS (src/constants/links.js).
 * Es la única fuente: si cambia el horario allí, cambian la web, el JSON-LD y los turnos de reserva.
 *
 * Ecuador continental está en UTC-5 todo el año (sin horario de verano).
 * Este módulo no usa la base de datos: sirve en el servidor y en el navegador.
 */
import { OFFICE_HOURS } from '../constants/links';
import { BUSINESS_CONFIG } from '../config/business';

export const CLINIC_TZ = 'America/Guayaquil';
export const CLINIC_OFFSET = '-05:00';
const OFFSET_MS = -5 * 60 * 60 * 1000;

const DAY_INDEX: Record<string, number> = {
  domingo: 0,
  lunes: 1,
  martes: 2,
  miercoles: 3,
  jueves: 4,
  viernes: 5,
  sabado: 6,
};

export const SCHEMA_DAYS = [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
] as const;

export interface OfficeBlock {
  /** 0 = domingo … 6 = sábado */
  weekdays: number[];
  /** "HH:MM" */
  start: string;
  /** "HH:MM" */
  end: string;
}

function stripAccents(text: string): string {
  return text.normalize('NFD').replace(/[̀-ͯ]/g, '');
}

/** "16h00", "16h", "16:00" → "16:00" */
function toHHMM(raw: string): string | null {
  const match = raw.trim().match(/^(\d{1,2})\s*[h:.]?\s*(\d{2})?/i);
  if (!match) return null;
  const hours = Number(match[1]);
  const minutes = Number(match[2] ?? '0');
  if (hours > 23 || minutes > 59) return null;
  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`;
}

export const OFFICE_BLOCKS: OfficeBlock[] = OFFICE_HOURS.flatMap((slot: { days: string; time: string }) => {
  const weekdays = slot.days
    .split(/,|\sy\s/)
    .map((day) => DAY_INDEX[stripAccents(day.trim().toLowerCase())])
    .filter((day): day is number => day !== undefined);

  const [startRaw, endRaw] = slot.time.split('-');
  const start = startRaw ? toHHMM(startRaw) : null;
  const end = endRaw ? toHHMM(endRaw) : null;

  if (weekdays.length === 0 || !start || !end || start >= end) return [];
  return [{ weekdays, start, end }];
});

export function minutesOf(hhmm: string): number {
  const [hours, minutes] = hhmm.split(':').map(Number);
  return hours * 60 + minutes;
}

/** Fecha de hoy (YYYY-MM-DD) en Ambato, sin importar la zona horaria del servidor o del visitante. */
export function todayInClinic(now: number = Date.now()): string {
  return new Date(now + OFFSET_MS).toISOString().slice(0, 10);
}

/** Fecha (YYYY-MM-DD) en Ambato de un instante ISO. */
export function clinicDateOf(iso: string): string {
  return new Date(new Date(iso).getTime() + OFFSET_MS).toISOString().slice(0, 10);
}

export function addDays(date: string, days: number): string {
  const d = new Date(`${date}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** Día de la semana (0 = domingo) de una fecha de calendario YYYY-MM-DD. */
export function weekdayOf(date: string): number {
  return new Date(`${date}T12:00:00Z`).getUTCDay();
}

export function blocksForDate(date: string): OfficeBlock[] {
  const weekday = weekdayOf(date);
  return OFFICE_BLOCKS.filter((block) => block.weekdays.includes(weekday));
}

export function isClosedDate(date: string): boolean {
  return (
    BUSINESS_CONFIG.closedDates.includes(date) ||
    BUSINESS_CONFIG.recurringClosedDates.includes(date.slice(5))
  );
}

/** Instante ISO con la zona de Ambato: clinicIso('2026-12-15', 960) → "2026-12-15T16:00:00-05:00" */
export function clinicIso(date: string, minutesFromMidnight: number): string {
  const hours = String(Math.floor(minutesFromMidnight / 60)).padStart(2, '0');
  const minutes = String(minutesFromMidnight % 60).padStart(2, '0');
  return `${date}T${hours}:${minutes}:00${CLINIC_OFFSET}`;
}

/** Inicio y fin (exclusivo) de un día de Ambato, para consultar la base de datos. */
export function dayRange(date: string, days = 1): { from: string; to: string } {
  return {
    from: `${date}T00:00:00${CLINIC_OFFSET}`,
    to: `${addDays(date, days)}T00:00:00${CLINIC_OFFSET}`,
  };
}

/** Próximos días con horario de consulta, empezando por `fromDate`. */
export function upcomingOfficeDays(fromDate: string, count: number): string[] {
  const days: string[] = [];
  const limit = BUSINESS_CONFIG.maximumAdvanceBooking;
  for (let i = 0; i <= limit && days.length < count; i++) {
    const date = addDays(fromDate, i);
    if (blocksForDate(date).length > 0 && !isClosedDate(date)) days.push(date);
  }
  return days;
}

// ---------------------------------------------------------------------------
// Formato para mostrar (siempre en hora de Ambato)
// ---------------------------------------------------------------------------

function noonOf(date: string): Date {
  return new Date(`${date}T12:00:00${CLINIC_OFFSET}`);
}

/** "mar" */
export function formatWeekdayShort(date: string): string {
  return noonOf(date).toLocaleDateString('es-EC', { weekday: 'short', timeZone: CLINIC_TZ }).replace('.', '');
}

/** "dic" */
export function formatMonthShort(date: string): string {
  return noonOf(date).toLocaleDateString('es-EC', { month: 'short', timeZone: CLINIC_TZ }).replace('.', '');
}

/** "martes, 15 de diciembre" */
export function formatDateLong(date: string): string {
  return noonOf(date).toLocaleDateString('es-EC', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    timeZone: CLINIC_TZ,
  });
}

/** "16:30" */
export function formatTime(iso: string): string {
  return new Date(iso).toLocaleTimeString('es-EC', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
    timeZone: CLINIC_TZ,
  });
}

/** Primera letra en mayúscula, para títulos: "Martes, 15 de diciembre" */
export function capitalizeFirst(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}
