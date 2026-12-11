import { pushEndpointSchema, pushSubscriptionSchema } from '@/lib/integraciones';
import { vapidKeys } from '@/server/avisos';
import { parseJson, staffRoute } from '@/server/http';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

/** Clave pública para suscribirse y los dispositivos de la persona que tienen los avisos activos. */
export const GET = staffRoute(async ({ repo, staff }) => {
  const [keys, devices] = await Promise.all([vapidKeys(repo), repo.listPushSubscriptions(staff.id)]);
  return {
    publicKey: keys.publicKey,
    devices: devices.map((d) => ({ endpoint: d.endpoint, device: d.device, createdAt: d.createdAt })),
  };
});

/** Activa los avisos en este dispositivo. */
export const POST = staffRoute(async ({ request, repo, staff }) => {
  const input = await parseJson(request, pushSubscriptionSchema);
  await repo.savePushSubscription({
    staffId: staff.id,
    endpoint: input.endpoint,
    p256dh: input.keys.p256dh,
    auth: input.keys.auth,
    device: input.device || null,
  });
  return { ok: true };
});

/** Desactiva los avisos en este dispositivo. */
export const DELETE = staffRoute(async ({ request, repo, staff }) => {
  const { endpoint } = await parseJson(request, pushEndpointSchema);
  await repo.deletePushSubscription(endpoint, staff.id);
  return { ok: true };
});
