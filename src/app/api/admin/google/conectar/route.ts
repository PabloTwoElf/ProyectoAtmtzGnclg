import { randomBytes } from 'node:crypto';
import { NextResponse } from 'next/server';
import { STATE_COOKIE, authorizationUrl, googleCredentials } from '@/server/google/calendar';
import { originOf, staffRoute } from '@/server/http';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

/** Lleva a la pantalla de Google para dar permiso al calendario. */
export const GET = staffRoute(async ({ request }) => {
  const origin = originOf(request);
  if (!googleCredentials()) return NextResponse.redirect(`${origin}/admin/ajustes?google=sin-credencial`);
  // "state" de un solo uso en una cookie: la vuelta de Google solo se acepta si la empezó este navegador
  const state = randomBytes(24).toString('base64url');
  const response = NextResponse.redirect(authorizationUrl(origin, state));
  response.cookies.set({
    name: STATE_COOKIE,
    value: state,
    httpOnly: true,
    sameSite: 'lax',
    secure: origin.startsWith('https://'),
    path: '/api/admin/google',
    maxAge: 600,
  });
  return response;
});
