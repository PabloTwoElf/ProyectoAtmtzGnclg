import { googlePrefsSchema } from '@/lib/integraciones';
import { disconnect, googleStatus, updatePrefs } from '@/server/google/calendar';
import { originOf, parseJson, staffRoute } from '@/server/http';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

/** Estado de Google Calendar (sin el token). */
export const GET = staffRoute(async ({ request, repo }) => ({ google: await googleStatus(repo, originOf(request)) }));

/** Recordatorio y bloqueo de horas ocupadas. */
export const PATCH = staffRoute(async ({ request, repo }) => {
  await updatePrefs(repo, await parseJson(request, googlePrefsSchema));
  return { google: await googleStatus(repo, originOf(request)) };
});

/** Desconectar: se retira el permiso en Google y se borra. Los eventos ya creados se quedan en el calendario. */
export const DELETE = staffRoute(async ({ request, repo }) => {
  await disconnect(repo);
  return { google: await googleStatus(repo, originOf(request)) };
});
