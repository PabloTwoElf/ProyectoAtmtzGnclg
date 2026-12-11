/**
 * Protege el panel: /admin/* y /api/admin/* exigen sesión.
 * Sin sesión, las páginas van a /admin/login y la API responde 401.
 * (Cada ruta de la API vuelve a comprobar la sesión: esto es la primera barrera.)
 */
import { NextResponse, type NextRequest } from 'next/server';
import { SESSION_COOKIE, verifySession } from './lib/auth/session-token';
import { authSecret } from './lib/data-mode';

const LOGIN = '/admin/login';

/** Solo se permite volver a rutas del panel (evita redirecciones a otros sitios). */
function safeNext(value: string | null): string {
  return value && value.startsWith('/admin') && !value.startsWith('//') && !value.startsWith(LOGIN) ? value : '/admin/dashboard';
}

export async function middleware(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const session = await verifySession(request.cookies.get(SESSION_COOKIE)?.value, authSecret());

  if (pathname === LOGIN) {
    // ?salir: la sesión ya no vale (acceso quitado o contraseña cambiada en otro equipo): se borra y se muestra el login
    if (request.nextUrl.searchParams.has('salir')) {
      const response = NextResponse.next();
      response.cookies.delete(SESSION_COOKIE);
      return response;
    }
    if (session) return NextResponse.redirect(new URL(safeNext(request.nextUrl.searchParams.get('next')), request.url));
    return NextResponse.next();
  }
  if (pathname.startsWith('/api/admin/auth/')) return NextResponse.next();
  if (session) return NextResponse.next();

  if (pathname.startsWith('/api/')) {
    return NextResponse.json({ error: 'Tu sesión expiró. Vuelve a ingresar.' }, { status: 401 });
  }
  const url = new URL(LOGIN, request.url);
  if (pathname !== '/admin' && pathname !== '/admin/') url.searchParams.set('next', `${pathname}${search}`);
  return NextResponse.redirect(url);
}

export const config = {
  matcher: ['/admin/:path*', '/api/admin/:path*'],
};
