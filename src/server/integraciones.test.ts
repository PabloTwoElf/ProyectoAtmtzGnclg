/**
 * Google Calendar y avisos sobre el repositorio local, con Google y el servicio de avisos simulados:
 * qué se envía a Google, que los fallos no rompan la agenda y que las horas ocupadas se respeten.
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import type { Repository } from './db/repository';
import type { AgendaItem } from '@/lib/medical/types';

const sent: Array<{ endpoint: string; payload: any }> = [];
vi.mock('web-push', () => ({
  default: {
    generateVAPIDKeys: () => ({ publicKey: `pub-${Math.random()}`, privateKey: 'priv' }),
    sendNotification: vi.fn(async (sub: { endpoint: string }, payload: string) => {
      if (sub.endpoint.includes('caducada')) throw Object.assign(new Error('Gone'), { statusCode: 410 });
      sent.push({ endpoint: sub.endpoint, payload: JSON.parse(payload) });
      return { statusCode: 201 };
    }),
  },
}));

const dir = mkdtempSync(path.join(tmpdir(), 'gyneac-google-'));
process.env.LOCAL_DATA_DIR = dir;
delete process.env.ADMIN_EMAIL;
delete process.env.ADMIN_PASSWORD;
process.env.GOOGLE_CLIENT_ID = '123-abc.apps.googleusercontent.com';
process.env.GOOGLE_CLIENT_SECRET = 'GOCSPX-prueba';

interface Call {
  method: string;
  url: string;
  body: any;
}
let calls: Call[] = [];
/** Respuestas de "Google": eventos existentes, eventos del calendario y si el permiso sigue vivo */
const google = { events: new Map<string, any>(), busy: [] as any[], grantValid: true };

function response(status: number, body: unknown = {}) {
  return new Response(status === 204 ? null : JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
}

const fakeFetch = vi.fn(async (input: string | URL, init: RequestInit = {}) => {
  const url = String(input);
  const method = init.method ?? 'GET';
  const body = init.body instanceof URLSearchParams ? Object.fromEntries(init.body) : init.body ? JSON.parse(String(init.body)) : null;
  calls.push({ method, url, body });
  if (url.startsWith('https://oauth2.googleapis.com/token')) {
    return google.grantValid ? response(200, { access_token: 'ya29.prueba', expires_in: 3600 }) : response(400, { error: 'invalid_grant' });
  }
  if (url.startsWith('https://oauth2.googleapis.com/revoke')) return response(200);
  const match = url.match(/\/calendars\/primary\/events(?:\/([a-v0-9]+))?/);
  if (!match) return response(404);
  const id = match[1];
  if (method === 'GET') return response(200, { items: google.busy });
  if (method === 'PUT') return google.events.has(id) ? (google.events.set(id, body), response(200, body)) : response(404, { error: { message: 'Not Found' } });
  if (method === 'POST') {
    google.events.set(body.id, body);
    return response(200, body);
  }
  if (method === 'DELETE') return google.events.delete(id) ? response(204) : response(410);
  return response(400);
});

let repo: Repository;
let calendar: typeof import('./google/calendar');
let agenda: typeof import('./agenda');
let avisos: typeof import('./avisos');
let integraciones: typeof import('./integraciones');
let staffId: string;
let cita: AgendaItem;

beforeAll(async () => {
  vi.stubGlobal('fetch', fakeFetch);
  const { LocalRepository } = await import('./db/local');
  repo = new LocalRepository();
  calendar = await import('./google/calendar');
  agenda = await import('./agenda');
  avisos = await import('./avisos');
  integraciones = await import('./integraciones');
  staffId = (await repo.findStaffByEmail('doctor@demo.local'))!.id;
  const [service] = await repo.listServices();
  const [patient] = await repo.listPatients({ limit: 1 });
  cita = await agenda.createStaffAppointment(repo, {
    patientId: patient.id,
    serviceId: service.id,
    startAt: '2030-03-05T15:00:00.000Z',
    notes: 'nota clínica',
    status: 'CONFIRMED',
    force: true,
  });
});

beforeEach(() => {
  calls = [];
});

afterAll(() => {
  vi.unstubAllGlobals();
  rmSync(dir, { recursive: true, force: true });
});

describe('ajustes y dispositivos en el repositorio', () => {
  it('initSetting guarda solo la primera vez', async () => {
    expect(await repo.initSetting('prueba', { a: 1 })).toEqual({ a: 1 });
    expect(await repo.initSetting('prueba', { a: 2 })).toEqual({ a: 1 });
    await repo.deleteSetting('prueba');
    expect(await repo.getSetting('prueba')).toBeNull();
  });

  it('una suscripción por navegador: el mismo endpoint se actualiza', async () => {
    const base = { staffId, endpoint: 'https://push.example/uno', p256dh: 'p'.repeat(20), auth: 'a'.repeat(10), device: 'Chrome en Windows' };
    await repo.savePushSubscription(base);
    await repo.savePushSubscription({ ...base, device: 'Chrome en Android' });
    const list = await repo.listPushSubscriptions(staffId);
    expect(list).toHaveLength(1);
    expect(list[0].device).toBe('Chrome en Android');
    expect(await repo.deletePushSubscription(base.endpoint, 'otra-persona')).toBe(false);
    expect(await repo.deletePushSubscription(base.endpoint, staffId)).toBe(true);
  });
});

describe('Google Calendar', () => {
  it('sin conectar no llama a Google', async () => {
    await calendar.syncAppointment(repo, cita);
    expect(await calendar.googleBusy(repo, { from: '2030-03-05T05:00:00.000Z', to: '2030-03-06T05:00:00.000Z' })).toEqual([]);
    expect(calls).toHaveLength(0);
  });

  it('guarda el permiso cifrado y nunca lo muestra', async () => {
    await calendar.saveConnection(repo, { refreshToken: '1//refresh-secreto', email: 'doctor@gmail.com', connectedBy: 'doctor@demo.local' });
    const raw = JSON.stringify(await repo.getSetting('google_calendar'));
    expect(raw).not.toContain('refresh-secreto');
    const status = await calendar.googleStatus(repo, 'https://ginecac.vercel.app');
    expect(JSON.stringify(status)).not.toContain('refresh');
    expect(status).toMatchObject({ configured: true, connected: true, email: 'doctor@gmail.com', reminderMinutes: 60, blockBusy: true });
    expect(status.redirectUri).toBe('https://ginecac.vercel.app/api/admin/google/callback');
  });

  it('crea el evento con su ID fijo (actualiza si ya existe) y lo borra al cancelar', async () => {
    await calendar.syncAppointment(repo, cita);
    const token = calls.find((c) => c.url.includes('oauth2.googleapis.com/token'));
    expect(token?.body).toMatchObject({ grant_type: 'refresh_token', refresh_token: '1//refresh-secreto' });
    expect(calls.map((c) => c.method).slice(-2)).toEqual(['PUT', 'POST']);
    const id = (await import('./google/eventos')).eventIdFor(cita.id);
    expect(google.events.get(id)).toMatchObject({ id, reminders: { useDefault: false, overrides: [{ method: 'popup', minutes: 60 }] } });
    expect(JSON.stringify(google.events.get(id))).not.toContain('nota clínica');

    calls = [];
    await calendar.syncAppointment(repo, { ...cita, status: 'COMPLETED' });
    expect(calls.map((c) => c.method)).toEqual(['PUT']); // token en caché, evento ya existente

    await calendar.syncAppointment(repo, { ...cita, status: 'CANCELLED' });
    expect(google.events.has(id)).toBe(false);
  });

  it('sincronizar ahora envía las citas futuras', async () => {
    const result = await calendar.syncUpcoming(repo);
    expect(result.failed).toBe(0);
    expect(result.upserted + result.removed).toBe(result.total);
    expect(google.events.size).toBeGreaterThan(0);
    expect((await calendar.googleStatus(repo, 'https://x.test')).lastSyncAt).not.toBeNull();
  });

  it('las horas ocupadas en Google bloquean la web y avisan en el panel (se puede agendar igual)', async () => {
    // Primer día con al menos dos turnos libres dentro del plazo de reserva web
    const { addDays, todayInClinic } = await import('@/lib/schedule');
    const [service] = await repo.listServices();
    let date = '';
    let libres: string[] = [];
    for (let i = 2; i < 30 && libres.length < 2; i++) {
      date = addDays(todayInClinic(), i);
      libres = await agenda.availableSlots(repo, date, service.id);
    }
    expect(libres.length).toBeGreaterThan(1);
    const ocupado = { start: libres[0], end: new Date(Date.parse(libres[0]) + 30 * 60000).toISOString() };
    google.busy = [
      { id: 'mio', start: { dateTime: ocupado.start }, end: { dateTime: ocupado.end } },
      { id: 'libre', transparency: 'transparent', start: { dateTime: libres[1] }, end: { dateTime: ocupado.end } },
    ];
    await calendar.updatePrefs(repo, { blockBusy: true }); // limpia la caché de horas ocupadas

    const web = await agenda.availableSlots(repo, date, service.id);
    expect(web).not.toContain(libres[0]);
    expect(web).toContain(libres[1]);
    expect(await agenda.availableSlots(repo, date, service.id, true)).toContain(libres[0]); // el panel ve todo

    const [patient] = await repo.listPatients({ limit: 1 });
    const input = { patientId: patient.id, serviceId: service.id, startAt: libres[0], notes: null, status: 'CONFIRMED' as const, force: false };
    await expect(agenda.createStaffAppointment(repo, input)).rejects.toMatchObject({ status: 409, extra: { overlap: 'google' } });
    const forzada = await agenda.createStaffAppointment(repo, { ...input, force: true });
    await repo.updateAppointment(forzada.id, { status: 'CANCELLED' });

    await calendar.updatePrefs(repo, { blockBusy: false });
    expect(await agenda.availableSlots(repo, date, service.id)).toContain(libres[0]);
    google.busy = [];
  });

  it('si Google retira el permiso, la cita se guarda igual y el error queda en Ajustes', async () => {
    google.grantValid = false;
    await calendar.saveConnection(repo, { refreshToken: '1//otro', email: 'doctor@gmail.com', connectedBy: 'doctor@demo.local' });
    await expect(integraciones.alCambiarCita(repo, cita)).resolves.toBeUndefined();
    const status = await calendar.googleStatus(repo, 'https://x.test');
    expect(status.lastError).toMatch(/vuelve a conectar/i);
    google.grantValid = true;
  });

  it('desconectar borra el permiso y lo retira en Google', async () => {
    await calendar.disconnect(repo);
    expect(calls.some((c) => c.url.includes('/revoke'))).toBe(true);
    expect((await calendar.googleStatus(repo, 'https://x.test')).connected).toBe(false);
  });
});

describe('avisos al instante', () => {
  it('las claves se generan una vez y se guardan', async () => {
    const first = await avisos.vapidKeys(repo);
    const stored = (await repo.getSetting<{ publicKey: string; privateKey: string }>('web_push_vapid'))!;
    expect(stored.publicKey).toBe(first.publicKey);
    expect(stored.privateKey).not.toBe('priv'); // cifrada
    expect((await avisos.vapidKeys(repo)).publicKey).toBe(first.publicKey);
  });

  it('avisa de la reserva web con nombre corto y olvida los dispositivos caducados', async () => {
    const keys = { p256dh: 'p'.repeat(20), auth: 'a'.repeat(10), device: null };
    await repo.savePushSubscription({ staffId, endpoint: 'https://push.example/activa', ...keys });
    await repo.savePushSubscription({ staffId, endpoint: 'https://push.example/caducada', ...keys });
    sent.length = 0;
    await integraciones.alCambiarCita(repo, { ...cita, patientName: 'Ana María Pérez' }, { avisar: true });
    expect(sent).toHaveLength(1);
    expect(sent[0].payload).toMatchObject({ title: 'Nueva cita desde la web', url: '/admin/agenda?fecha=2030-03-05' });
    expect(sent[0].payload.body).toContain('Ana M.');
    expect(sent[0].payload.body).not.toContain('Pérez');
    expect((await repo.listPushSubscriptions()).map((s) => s.endpoint)).toEqual(['https://push.example/activa']);
  });
});
