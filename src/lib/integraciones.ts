/**
 * Google Calendar y avisos al instante: tipos y validaciones compartidos entre servidor y navegador.
 */
import { z } from 'zod';

/** Anticipación del recordatorio de Google Calendar (minutos antes de la cita). */
export const REMINDER_OPTIONS = [10, 15, 30, 60, 120, 1440] as const;
export const DEFAULT_REMINDER = 60;

export function reminderLabel(minutes: number): string {
  if (minutes % 1440 === 0) return minutes === 1440 ? '1 día antes' : `${minutes / 1440} días antes`;
  if (minutes % 60 === 0) return minutes === 60 ? '1 hora antes' : `${minutes / 60} horas antes`;
  return `${minutes} minutos antes`;
}

/** Lo que se guarda en clinic_settings["google_calendar"]. El token de Google va cifrado. */
export interface GoogleCalendarSettings {
  refreshToken: string;
  email: string | null;
  calendarId: string;
  connectedAt: string;
  connectedBy: string;
  /** null = sin recordatorio */
  reminderMinutes: number | null;
  /** Las horas ocupadas en Google Calendar no se ofrecen en la reserva web */
  blockBusy: boolean;
  lastSyncAt: string | null;
  lastError: string | null;
}

/** Lo que ve el panel (nunca el token). */
export interface GoogleCalendarStatus {
  /** Hay credencial de Google en el servidor (GOOGLE_CLIENT_ID y GOOGLE_CLIENT_SECRET) */
  configured: boolean;
  connected: boolean;
  email: string | null;
  connectedAt: string | null;
  connectedBy: string | null;
  reminderMinutes: number | null;
  blockBusy: boolean;
  lastSyncAt: string | null;
  lastError: string | null;
  /** URI que debe estar autorizada en la credencial de Google */
  redirectUri: string;
}

export const googlePrefsSchema = z
  .object({
    reminderMinutes: z.number().int().min(0).max(40320).nullable().optional(),
    blockBusy: z.boolean().optional(),
  })
  .refine((prefs) => prefs.reminderMinutes !== undefined || prefs.blockBusy !== undefined, { message: 'No hay cambios' });

/** Un dispositivo que recibe avisos (suscripción Web Push del navegador). */
export interface PushSubscriptionRecord {
  id: string;
  staffId: string;
  endpoint: string;
  p256dh: string;
  auth: string;
  device: string | null;
  createdAt: string;
}

export const pushSubscriptionSchema = z.object({
  endpoint: z
    .string()
    .url()
    .max(1000)
    .refine((url) => url.startsWith('https://'), 'Suscripción inválida'),
  keys: z.object({
    p256dh: z.string().min(10).max(200),
    auth: z.string().min(8).max(100),
  }),
  device: z.string().trim().max(120).optional(),
});

export const pushEndpointSchema = z.object({ endpoint: z.string().url().max(1000) });
