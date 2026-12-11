/**
 * Avisos al instante (Web Push) en los dispositivos del equipo que los activaron.
 *
 * Las claves VAPID salen de VAPID_PUBLIC_KEY / VAPID_PRIVATE_KEY si existen; si no, se generan
 * una sola vez y se guardan en la base (la privada, cifrada). Así funcionan sin configurar nada.
 */
import webpush from 'web-push';
import { SITE } from '@/lib/site';
import { logger } from '@/lib/logger';
import type { AgendaItem } from '@/lib/medical/types';
import { capitalizeFirst, formatDateLong, formatTime } from '@/lib/schedule';
import type { Repository } from './db';
import { decryptSecret, encryptSecret } from './secretos';

const VAPID_KEY = 'web_push_vapid';
const VAPID_PURPOSE = 'web-push-vapid';

interface VapidKeys {
  publicKey: string;
  privateKey: string;
}

let vapidCache: Promise<VapidKeys> | null = null;

function subject(): string {
  const fromEnv = process.env.VAPID_SUBJECT?.trim();
  if (fromEnv) return fromEnv;
  // Apple rechaza "localhost": en la PC de pruebas se usa la web publicada
  return SITE.url.startsWith('https://') ? SITE.url : 'https://ginecac.vercel.app';
}

async function loadVapid(repo: Repository): Promise<VapidKeys> {
  const publicKey = process.env.VAPID_PUBLIC_KEY?.trim();
  const privateKey = process.env.VAPID_PRIVATE_KEY?.trim();
  if (publicKey && privateKey) return { publicKey, privateKey };

  const fresh = webpush.generateVAPIDKeys();
  const stored = await repo.initSetting(VAPID_KEY, {
    publicKey: fresh.publicKey,
    privateKey: encryptSecret(fresh.privateKey, VAPID_PURPOSE),
  });
  const privatePlain = decryptSecret(stored.privateKey, VAPID_PURPOSE);
  if (privatePlain) return { publicKey: stored.publicKey, privateKey: privatePlain };

  // AUTH_SECRET cambió: las claves viejas ya no sirven. Se reemplazan (los dispositivos se vuelven a suscribir solos).
  const replacement = { publicKey: fresh.publicKey, privateKey: encryptSecret(fresh.privateKey, VAPID_PURPOSE) };
  await repo.saveSetting(VAPID_KEY, replacement);
  return fresh;
}

export function vapidKeys(repo: Repository): Promise<VapidKeys> {
  vapidCache ??= loadVapid(repo).catch((error) => {
    vapidCache = null;
    throw error;
  });
  return vapidCache;
}

export interface AvisoPayload {
  title: string;
  body: string;
  /** Página del panel que se abre al tocar el aviso */
  url: string;
  /** Avisos con la misma etiqueta se reemplazan en lugar de acumularse */
  tag?: string;
}

/** Envía un aviso a todos los dispositivos (o a los de una persona). Nunca lanza error. */
export async function sendAviso(repo: Repository, payload: AvisoPayload, staffId?: string): Promise<{ sent: number; failed: number }> {
  const result = { sent: 0, failed: 0 };
  try {
    const subscriptions = await repo.listPushSubscriptions(staffId);
    if (!subscriptions.length) return result;
    const keys = await vapidKeys(repo);
    const vapidDetails = { subject: subject(), publicKey: keys.publicKey, privateKey: keys.privateKey };
    const body = JSON.stringify(payload);

    await Promise.all(
      subscriptions.map(async (subscription) => {
        try {
          await webpush.sendNotification(
            { endpoint: subscription.endpoint, keys: { p256dh: subscription.p256dh, auth: subscription.auth } },
            body,
            { vapidDetails, TTL: 6 * 60 * 60, urgency: 'high', timeout: 5000 }
          );
          result.sent += 1;
        } catch (error: any) {
          result.failed += 1;
          // 404/410: el navegador anuló la suscripción (avisos desactivados, sitio borrado…): se olvida
          if (error?.statusCode === 404 || error?.statusCode === 410) {
            await repo.deletePushSubscription(subscription.endpoint).catch(() => undefined);
          } else {
            logger.warn({ status: error?.statusCode, err: { message: error?.message } }, 'Aviso no enviado');
          }
        }
      })
    );
  } catch (error) {
    logger.warn({ err: { message: error instanceof Error ? error.message : String(error) } }, 'Avisos');
  }
  return result;
}

/** "Ana Pérez Gómez" → "Ana P." (el aviso puede verse en la pantalla bloqueada) */
export function nombreCorto(name: string): string {
  const [first = '', second = ''] = name.trim().split(/\s+/);
  return second ? `${first} ${second[0].toUpperCase()}.` : first;
}

export function avisoNuevaReserva(appointment: AgendaItem): AvisoPayload {
  return {
    title: 'Nueva cita desde la web',
    body: `${nombreCorto(appointment.patientName)} · ${appointment.serviceName ?? 'Consulta'}\n${capitalizeFirst(formatDateLong(appointment.clinicDate))}, ${formatTime(appointment.startAt)}`,
    url: `/admin/agenda?fecha=${appointment.clinicDate}`,
    tag: `cita-${appointment.id}`,
  };
}
