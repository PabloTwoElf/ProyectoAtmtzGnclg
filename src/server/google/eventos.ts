/**
 * Traducción entre citas del panel y eventos de Google Calendar (sin red: se prueba aparte).
 */
import { DOCTOR } from '@/config/clinic';
import { CLINIC_TZ, clinicIso } from '@/lib/schedule';
import { STATUS_LABEL, type AgendaItem, type AppointmentStatus } from '@/lib/medical/types';

/**
 * ID del evento derivado del de la cita: así nunca se duplica y se puede actualizar o borrar sin guardar nada más.
 * Google acepta base32hex (a-v y 0-9); un UUID sin guiones solo usa 0-9 y a-f.
 */
export function eventIdFor(appointmentId: string): string {
  return `gac${appointmentId.toLowerCase().replace(/[^0-9a-f]/g, '')}`;
}

/** Las citas canceladas o vencidas se quitan de Google Calendar para liberar la hora. */
export function belongsInGoogle(status: AppointmentStatus): boolean {
  return status !== 'CANCELLED' && status !== 'EXPIRED';
}

/** Colores de Google: 5 amarillo (por confirmar), 6 naranja (transferencia), 3 morado (confirmada), 2 verde (atendida). */
const COLOR: Partial<Record<AppointmentStatus, string>> = { PENDING: '5', AWAITING_TRANSFER: '6', CONFIRMED: '3', COMPLETED: '2' };

export interface EventOptions {
  reminderMinutes: number | null;
  siteUrl: string;
}

export function eventFromAppointment(appointment: AgendaItem, { reminderMinutes, siteUrl }: EventOptions) {
  const service = appointment.serviceName ?? 'Consulta';
  const pending = appointment.status === 'PENDING' || appointment.status === 'AWAITING_TRANSFER';
  const panel = `${siteUrl}/admin/agenda?fecha=${appointment.clinicDate}`;
  return {
    summary: `${pending ? 'Por confirmar · ' : ''}${appointment.patientName} · ${service}`,
    description: [
      `${service} — ${STATUS_LABEL[appointment.status]}`,
      appointment.patientPhone ? `WhatsApp: ${appointment.patientPhone}` : null,
      `Ver en el panel: ${panel}`,
      '',
      'Cita del panel de GYNE-AC: los cambios se hacen en el panel y llegan aquí solos.',
    ]
      .filter((line) => line !== null)
      .join('\n'),
    location: DOCTOR.address,
    start: { dateTime: appointment.startAt, timeZone: CLINIC_TZ },
    end: { dateTime: appointment.endAt, timeZone: CLINIC_TZ },
    colorId: COLOR[appointment.status],
    status: 'confirmed',
    transparency: 'opaque',
    reminders: {
      useDefault: false,
      overrides: reminderMinutes === null ? [] : [{ method: 'popup', minutes: reminderMinutes }],
    },
    extendedProperties: { private: { gyneacId: appointment.id } },
    source: { title: 'Panel GYNE-AC', url: panel },
  };
}

export interface GoogleEventLite {
  id?: string;
  status?: string;
  transparency?: string;
  start?: { dateTime?: string; date?: string };
  end?: { dateTime?: string; date?: string };
  extendedProperties?: { private?: Record<string, string> };
}

function instant(point: GoogleEventLite['start']): number {
  if (point?.dateTime) return Date.parse(point.dateTime);
  if (point?.date) return Date.parse(clinicIso(point.date, 0));
  return Number.NaN;
}

/**
 * Horas ocupadas por eventos propios del doctor en Google (no las citas del panel, que ya se cuentan aparte).
 * Los eventos marcados "Disponible" (transparentes) no ocupan; los de todo el día solo si están "Ocupado".
 */
export function busyFromEvents(items: GoogleEventLite[]): Array<{ start: number; end: number }> {
  return items
    .filter((e) => e.status !== 'cancelled' && e.transparency !== 'transparent' && !e.extendedProperties?.private?.gyneacId)
    .map((e) => ({ start: instant(e.start), end: instant(e.end) }))
    .filter((range) => Number.isFinite(range.start) && Number.isFinite(range.end) && range.end > range.start);
}
