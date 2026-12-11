import { timingSafeEqual } from 'node:crypto';
import { NextResponse } from 'next/server';
import { CALENDAR_SCOPE, STATE_COOKIE, exchangeCode, saveConnection, syncUpcoming } from '@/server/google/calendar';
import { originOf, staffRoute } from '@/server/http';
import { logger } from '@/lib/logger';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';
export const maxDuration = 60;

function sameState(a: string | null | undefined, b: string | null | undefined): boolean {
  if (!a || !b || a.length !== b.length) return false;
  return timingSafeEqual(Buffer.from(a), Buffer.from(b));
}

/** Vuelta de Google: guarda el permiso (cifrado) y envía las citas que ya hay en la agenda. */
export const GET = staffRoute(async ({ request, repo, staff }) => {
  const origin = originOf(request);
  const back = (result: string) => {
    const response = NextResponse.redirect(`${origin}/admin/ajustes?google=${result}`);
    response.cookies.set({ name: STATE_COOKIE, value: '', path: '/api/admin/google', maxAge: 0 });
    return response;
  };

  const params = request.nextUrl.searchParams;
  if (params.get('error')) return back(params.get('error') === 'access_denied' ? 'cancelado' : 'error');
  if (!sameState(params.get('state'), request.cookies.get(STATE_COOKIE)?.value)) return back('caducado');
  const code = params.get('code');
  if (!code) return back('error');

  try {
    const granted = await exchangeCode(code, origin);
    if (!granted.scopes.includes(CALENDAR_SCOPE)) return back('sin-permiso');
    await saveConnection(repo, { refreshToken: granted.refreshToken, email: granted.email, connectedBy: staff.email });
  } catch (error) {
    logger.warn({ err: { message: error instanceof Error ? error.message : String(error) } }, 'Google: conexión fallida');
    return back('error');
  }
  // Las citas que ya estaban agendadas aparecen en el calendario desde el primer momento
  await syncUpcoming(repo).catch(() => undefined);
  return back('ok');
});
