/**
 * Google Calendar del consultorio: conexión (OAuth), envío de citas y horas ocupadas.
 *
 * - Cada cita del panel o de la web se crea, actualiza o borra en el calendario conectado.
 * - Las horas ocupadas en ese calendario (eventos propios del doctor) no se ofrecen en la reserva web.
 * - Nada de esto frena la agenda: si Google falla, la cita se guarda igual y el error se ve en Ajustes.
 */
import { DEFAULT_REMINDER, type GoogleCalendarSettings, type GoogleCalendarStatus } from '@/lib/integraciones';
import { SITE } from '@/lib/site';
import { dayRange, addDays, todayInClinic } from '@/lib/schedule';
import { logger } from '@/lib/logger';
import type { AgendaItem } from '@/lib/medical/types';
import type { Repository } from '../db';
import { badRequest } from '../errors';
import { decryptSecret, encryptSecret } from '../secretos';
import { belongsInGoogle, busyFromEvents, eventFromAppointment, eventIdFor, type GoogleEventLite } from './eventos';

const SETTINGS_KEY = 'google_calendar';
const TOKEN_PURPOSE = 'google-refresh-token';
const AUTH_URL = 'https://accounts.google.com/o/oauth2/v2/auth';
const TOKEN_URL = 'https://oauth2.googleapis.com/token';
const REVOKE_URL = 'https://oauth2.googleapis.com/revoke';
const API = 'https://www.googleapis.com/calendar/v3';
export const CALENDAR_SCOPE = 'https://www.googleapis.com/auth/calendar.events';
export const GOOGLE_SCOPES = ['openid', 'email', CALENDAR_SCOPE];
/** Cookie de un solo uso que une la ida a Google con la vuelta (evita que otro conecte su cuenta). */
export const STATE_COOKIE = 'gyneac_google_state';
/** Días hacia adelante que se envían con "Sincronizar ahora". */
const SYNC_DAYS = 180;

class GoogleError extends Error {
  constructor(
    message: string,
    readonly reconnect = false
  ) {
    super(message);
  }
}

export function googleCredentials(): { id: string; secret: string } | null {
  const id = process.env.GOOGLE_CLIENT_ID?.trim();
  const secret = process.env.GOOGLE_CLIENT_SECRET?.trim();
  return id && secret ? { id, secret } : null;
}

export const redirectUriFor = (origin: string) => `${origin}/api/admin/google/callback`;

export function authorizationUrl(origin: string, state: string): string {
  const credentials = googleCredentials();
  if (!credentials) throw badRequest('Falta la credencial de Google en el servidor (npm run google).');
  const params = new URLSearchParams({
    client_id: credentials.id,
    redirect_uri: redirectUriFor(origin),
    response_type: 'code',
    scope: GOOGLE_SCOPES.join(' '),
    access_type: 'offline',
    prompt: 'consent',
    include_granted_scopes: 'true',
    state,
  });
  return `${AUTH_URL}?${params}`;
}

/** Cambia el código que devuelve Google por un permiso duradero (refresh token) y el correo de la cuenta. */
export async function exchangeCode(code: string, origin: string): Promise<{ refreshToken: string; email: string | null; scopes: string[] }> {
  const credentials = googleCredentials();
  if (!credentials) throw new GoogleError('Falta la credencial de Google en el servidor.');
  const res = await fetch(TOKEN_URL, {
    method: 'POST',
    body: new URLSearchParams({
      code,
      client_id: credentials.id,
      client_secret: credentials.secret,
      redirect_uri: redirectUriFor(origin),
      grant_type: 'authorization_code',
    }),
    cache: 'no-store',
    signal: AbortSignal.timeout(10000),
  });
  const data = (await res.json().catch(() => ({}))) as Record<string, any>;
  if (!res.ok) throw new GoogleError(data.error_description || data.error || `Google respondió ${res.status}`);
  if (!data.refresh_token) throw new GoogleError('Google no entregó el permiso duradero. Vuelve a intentarlo.');
  // El id_token llega directo de Google por HTTPS: basta con leer el correo
  let email: string | null = null;
  try {
    email = JSON.parse(Buffer.from(String(data.id_token).split('.')[1], 'base64url').toString('utf8')).email ?? null;
  } catch {
    email = null;
  }
  tokenCache = { key: '', token: data.access_token, expiresAt: Date.now() + Number(data.expires_in ?? 0) * 1000 };
  return { refreshToken: data.refresh_token, email, scopes: String(data.scope ?? '').split(' ') };
}

// ---------------------------------------------------------------------------
// Ajustes guardados (caché corta: se leen en cada reserva)
// ---------------------------------------------------------------------------

let settingsCache: { at: number; value: Promise<GoogleCalendarSettings | null> } | null = null;

function readSettings(repo: Repository, fresh = false): Promise<GoogleCalendarSettings | null> {
  if (!fresh && settingsCache && Date.now() - settingsCache.at < 20_000) return settingsCache.value;
  const value = repo.getSetting<GoogleCalendarSettings>(SETTINGS_KEY).catch((error) => {
    settingsCache = null;
    throw error;
  });
  settingsCache = { at: Date.now(), value };
  return value;
}

async function writeSettings(repo: Repository, value: GoogleCalendarSettings) {
  await repo.saveSetting(SETTINGS_KEY, value);
  settingsCache = { at: Date.now(), value: Promise.resolve(value) };
}

export async function saveConnection(repo: Repository, input: { refreshToken: string; email: string | null; connectedBy: string }) {
  const previous = await readSettings(repo, true).catch(() => null);
  await writeSettings(repo, {
    refreshToken: encryptSecret(input.refreshToken, TOKEN_PURPOSE),
    email: input.email,
    calendarId: 'primary',
    connectedAt: new Date().toISOString(),
    connectedBy: input.connectedBy,
    reminderMinutes: previous ? previous.reminderMinutes : DEFAULT_REMINDER,
    blockBusy: previous?.blockBusy ?? true,
    lastSyncAt: null,
    lastError: null,
  });
  // El acceso recién obtenido al conectar (clave vacía) pasa a ser el de este permiso; cualquier otro se descarta
  const saved = await readSettings(repo);
  tokenCache = tokenCache?.key === '' && saved ? { ...tokenCache, key: saved.refreshToken } : null;
  busyCache.clear();
}

export async function disconnect(repo: Repository) {
  const settings = await readSettings(repo, true);
  const refresh = settings && decryptSecret(settings.refreshToken, TOKEN_PURPOSE);
  if (refresh) {
    await fetch(REVOKE_URL, { method: 'POST', body: new URLSearchParams({ token: refresh }), cache: 'no-store',
    signal: AbortSignal.timeout(5000) }).catch(
      () => undefined
    );
  }
  await repo.deleteSetting(SETTINGS_KEY);
  settingsCache = null;
  tokenCache = null;
  busyCache.clear();
}

export async function updatePrefs(repo: Repository, prefs: { reminderMinutes?: number | null; blockBusy?: boolean }) {
  const settings = await readSettings(repo, true);
  if (!settings) throw badRequest('Primero conecta Google Calendar.');
  await writeSettings(repo, {
    ...settings,
    ...(prefs.reminderMinutes !== undefined ? { reminderMinutes: prefs.reminderMinutes } : {}),
    ...(prefs.blockBusy !== undefined ? { blockBusy: prefs.blockBusy } : {}),
  });
  busyCache.clear();
}

export async function googleStatus(repo: Repository, origin: string): Promise<GoogleCalendarStatus> {
  const settings = await readSettings(repo, true);
  return {
    configured: Boolean(googleCredentials()),
    connected: Boolean(settings),
    email: settings?.email ?? null,
    connectedAt: settings?.connectedAt ?? null,
    connectedBy: settings?.connectedBy ?? null,
    reminderMinutes: settings ? settings.reminderMinutes : DEFAULT_REMINDER,
    blockBusy: settings?.blockBusy ?? true,
    lastSyncAt: settings?.lastSyncAt ?? null,
    lastError: settings?.lastError ?? null,
    redirectUri: redirectUriFor(origin),
  };
}

async function recordError(repo: Repository, error: unknown) {
  const message = error instanceof Error ? error.message : 'Error desconocido con Google Calendar';
  logger.warn({ err: { message } }, 'Google Calendar');
  const settings = await readSettings(repo, true).catch(() => null);
  if (settings && settings.lastError !== message) await writeSettings(repo, { ...settings, lastError: message }).catch(() => undefined);
}

// ---------------------------------------------------------------------------
// Acceso a la API
// ---------------------------------------------------------------------------

let tokenCache: { key: string; token: string; expiresAt: number } | null = null;

async function accessToken(settings: GoogleCalendarSettings): Promise<string> {
  if (tokenCache && tokenCache.key === settings.refreshToken && tokenCache.expiresAt - 60_000 > Date.now()) return tokenCache.token;
  const credentials = googleCredentials();
  if (!credentials) throw new GoogleError('Falta la credencial de Google en el servidor (npm run google).');
  const refresh = decryptSecret(settings.refreshToken, TOKEN_PURPOSE);
  if (!refresh) throw new GoogleError('No se pudo leer el permiso guardado: vuelve a conectar Google Calendar.', true);
  const res = await fetch(TOKEN_URL, {
    method: 'POST',
    body: new URLSearchParams({
      client_id: credentials.id,
      client_secret: credentials.secret,
      refresh_token: refresh,
      grant_type: 'refresh_token',
    }),
    cache: 'no-store',
    signal: AbortSignal.timeout(8000),
  });
  const data = (await res.json().catch(() => ({}))) as Record<string, any>;
  if (!res.ok) {
    if (data.error === 'invalid_grant') {
      throw new GoogleError('Google retiró el permiso o caducó. Vuelve a conectar Google Calendar en Ajustes.', true);
    }
    throw new GoogleError(`Google no respondió (${data.error || res.status}).`);
  }
  tokenCache = { key: settings.refreshToken, token: data.access_token, expiresAt: Date.now() + Number(data.expires_in) * 1000 };
  return data.access_token;
}

async function api(token: string, method: string, path: string, body?: unknown): Promise<{ status: number; data: any }> {
  const res = await fetch(`${API}${path}`, {
    method,
    headers: { Authorization: `Bearer ${token}`, ...(body ? { 'Content-Type': 'application/json' } : {}) },
    body: body ? JSON.stringify(body) : undefined,
    cache: 'no-store',
    signal: AbortSignal.timeout(8000),
  });
  const data = res.status === 204 ? null : await res.json().catch(() => null);
  if (res.status === 401) tokenCache = null;
  return { status: res.status, data };
}

function apiError(result: { status: number; data: any }): GoogleError {
  const message = result.data?.error?.message || `Google Calendar respondió ${result.status}`;
  return new GoogleError(`Google Calendar: ${message}`, result.status === 401 || result.status === 403);
}

/** Crea, actualiza o borra en Google el evento de una cita. */
async function pushAppointment(token: string, settings: GoogleCalendarSettings, appointment: AgendaItem): Promise<'upserted' | 'removed'> {
  const calendar = encodeURIComponent(settings.calendarId);
  const id = eventIdFor(appointment.id);
  if (!belongsInGoogle(appointment.status)) {
    const result = await api(token, 'DELETE', `/calendars/${calendar}/events/${id}?sendUpdates=none`);
    if (result.status < 300 || result.status === 404 || result.status === 410) return 'removed';
    throw apiError(result);
  }
  const event = eventFromAppointment(appointment, { reminderMinutes: settings.reminderMinutes, siteUrl: SITE.url });
  // Actualizar primero (también recupera un evento borrado a mano); si no existe, se crea con el mismo ID
  let result = await api(token, 'PUT', `/calendars/${calendar}/events/${id}?sendUpdates=none`, event);
  if (result.status === 404) {
    result = await api(token, 'POST', `/calendars/${calendar}/events?sendUpdates=none`, { id, ...event });
    if (result.status === 409) result = await api(token, 'PUT', `/calendars/${calendar}/events/${id}?sendUpdates=none`, event);
  }
  if (result.status >= 300) throw apiError(result);
  return 'upserted';
}

/** Lleva una cita a Google Calendar. Nunca lanza error: si falla, queda anotado en Ajustes. */
export async function syncAppointment(repo: Repository, appointment: AgendaItem): Promise<void> {
  try {
    const settings = await readSettings(repo);
    if (!settings || !googleCredentials()) return;
    await pushAppointment(await accessToken(settings), settings, appointment);
    if (settings.lastError) await writeSettings(repo, { ...settings, lastError: null });
  } catch (error) {
    await recordError(repo, error);
  }
}

/** Envía todas las citas de hoy en adelante (al conectar o con "Sincronizar ahora"). */
export async function syncUpcoming(repo: Repository): Promise<{ total: number; upserted: number; removed: number; failed: number; error: string | null }> {
  const settings = await readSettings(repo, true);
  if (!settings) throw badRequest('Primero conecta Google Calendar.');
  const today = todayInClinic();
  const appointments = await repo.listAgenda({ from: dayRange(today).from, to: dayRange(addDays(today, SYNC_DAYS)).to });
  const counts = { total: appointments.length, upserted: 0, removed: 0, failed: 0, error: null as string | null };

  let token: string;
  try {
    token = await accessToken(settings);
  } catch (error) {
    await recordError(repo, error);
    throw badRequest(error instanceof Error ? error.message : 'No se pudo conectar con Google Calendar.');
  }

  const queue = [...appointments];
  const worker = async () => {
    for (let appointment = queue.shift(); appointment; appointment = queue.shift()) {
      try {
        counts[await pushAppointment(token, settings, appointment)] += 1;
      } catch (error) {
        counts.failed += 1;
        counts.error ??= error instanceof Error ? error.message : 'Error con Google Calendar';
      }
    }
  };
  await Promise.all([worker(), worker(), worker(), worker()]);

  await writeSettings(repo, { ...settings, lastSyncAt: new Date().toISOString(), lastError: counts.error });
  return counts;
}

// ---------------------------------------------------------------------------
// Horas ocupadas en Google (para no ofrecerlas en la reserva web)
// ---------------------------------------------------------------------------

const busyCache = new Map<string, { at: number; value: Promise<Array<{ start: number; end: number }>> }>();

/** Nunca lanza error ni tarda más de ~3 s: si Google no responde, la agenda sigue como si no hubiera eventos. */
export async function googleBusy(repo: Repository, range: { from: string; to: string }): Promise<Array<{ start: number; end: number }>> {
  let settings: GoogleCalendarSettings | null;
  try {
    settings = await readSettings(repo);
  } catch {
    return []; // tabla aún no creada o base caída: la agenda decide sola
  }
  if (!settings || !settings.blockBusy || !googleCredentials()) return [];

  const key = `${settings.calendarId}|${range.from}|${range.to}`;
  let cached = busyCache.get(key);
  if (!cached || Date.now() - cached.at > 60_000) {
    if (busyCache.size > 200) busyCache.clear();
    const current = settings;
    // Un fallo también se guarda 1 minuto (como "sin eventos") para no frenar cada consulta mientras Google no responde
    const value = (async () => {
      const token = await accessToken(current);
      const params = new URLSearchParams({
        timeMin: range.from,
        timeMax: range.to,
        singleEvents: 'true',
        maxResults: '250',
        fields: 'items(id,status,transparency,start,end,extendedProperties)',
      });
      const result = await api(token, 'GET', `/calendars/${encodeURIComponent(current.calendarId)}/events?${params}`);
      if (result.status >= 300) throw apiError(result);
      return busyFromEvents((result.data?.items ?? []) as GoogleEventLite[]);
    })().catch((error) => {
      logger.warn({ err: { message: error instanceof Error ? error.message : String(error) } }, 'Google Calendar: horas ocupadas');
      return [];
    });
    cached = { at: Date.now(), value };
    busyCache.set(key, cached);
  }
  return Promise.race([cached.value, new Promise<Array<{ start: number; end: number }>>((resolve) => setTimeout(() => resolve([]), 3000))]);
}
