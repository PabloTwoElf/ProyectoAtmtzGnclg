import { googleStatus, syncUpcoming } from '@/server/google/calendar';
import { originOf, staffRoute } from '@/server/http';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';
export const maxDuration = 60;

/** Vuelve a enviar a Google Calendar todas las citas de hoy en adelante. */
export const POST = staffRoute(async ({ request, repo }) => {
  const result = await syncUpcoming(repo);
  return { result, google: await googleStatus(repo, originOf(request)) };
});
