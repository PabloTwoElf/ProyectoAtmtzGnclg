/**
 * Envoltorios de las rutas de la API: sesión, protección CSRF, validación y errores en un solo sitio.
 */
import { NextRequest, NextResponse } from 'next/server';
import type { ZodTypeAny, output } from 'zod';
import { HttpError, badRequest } from './errors';
import { getRepo, type Repository } from './db';
import { authSecret } from '@/lib/data-mode';
import { SESSION_COOKIE, SESSION_HOURS, verifySession, type SessionPayload } from '@/lib/auth/session-token';
import { SIN_PERMISO, permisoDeRuta, puede } from '@/lib/auth/roles';
import { logger } from '@/lib/logger';
import { activeStaff, type ActiveStaff } from './auth/staff';

export const NO_STORE = { 'Cache-Control': 'no-store' };

export function json(body: unknown, status = 200, headers: Record<string, string> = {}) {
  return NextResponse.json(body, { status, headers: { ...NO_STORE, ...headers } });
}

export function errorResponse(error: unknown) {
  if (error instanceof HttpError) {
    return json({ error: error.message, ...error.extra }, error.status);
  }
  // Sin datos de pacientes en el log: solo el error
  logger.error({ err: error instanceof Error ? { message: error.message, code: (error as any).code } : error }, 'API error');
  return json({ error: 'Algo salió mal. Intenta de nuevo.' }, 500);
}

export async function readSession(request: NextRequest): Promise<SessionPayload | null> {
  return verifySession(request.cookies.get(SESSION_COOKIE)?.value, authSecret());
}

/** Guarda la sesión en una cookie que el navegador no deja leer a los scripts. */
export function setSessionCookie(response: NextResponse, request: NextRequest, token: string) {
  response.cookies.set({
    name: SESSION_COOKIE,
    value: token,
    httpOnly: true,
    sameSite: 'lax',
    secure: request.nextUrl.protocol === 'https:',
    path: '/',
    maxAge: SESSION_HOURS * 3600,
  });
  return response;
}

/** Dirección pública con la que entró la petición (detrás del proxy de Vercel). */
export function originOf(request: NextRequest): string {
  const host = request.headers.get('x-forwarded-host') ?? request.headers.get('host') ?? request.nextUrl.host;
  const proto = request.headers.get('x-forwarded-proto')?.split(',')[0].trim() ?? request.nextUrl.protocol.replace(':', '');
  return `${proto}://${host}`;
}

/** Los cambios (POST/PATCH/DELETE) solo se aceptan desde la propia web. */
function sameOrigin(request: NextRequest): boolean {
  const origin = request.headers.get('origin');
  const host = request.headers.get('x-forwarded-host') ?? request.headers.get('host');
  if (origin) {
    try {
      return new URL(origin).host === host;
    } catch {
      return false;
    }
  }
  const site = request.headers.get('sec-fetch-site');
  return !site || site === 'same-origin' || site === 'none';
}

export async function parseJson<S extends ZodTypeAny>(request: NextRequest, schema: S): Promise<output<S>> {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    throw badRequest('Solicitud inválida');
  }
  return parse(schema, body);
}

export function parse<S extends ZodTypeAny>(schema: S, value: unknown): output<S> {
  const result = schema.safeParse(value);
  if (!result.success) {
    const first = result.error.errors[0];
    throw badRequest(first?.message ?? 'Revisa los datos', { fields: result.error.flatten().fieldErrors });
  }
  return result.data;
}

interface StaffContext<P> {
  request: NextRequest;
  params: P;
  session: SessionPayload;
  /** La cuenta tal como está ahora en la base (rol y nombre al día). */
  staff: ActiveStaff;
  repo: Repository;
}

/**
 * Ruta del panel: exige sesión válida de una cuenta activa, que su rol permita la ruta
 * (src/lib/auth/roles.ts) y, si cambia datos, que la petición venga de la propia web.
 */
export function staffRoute<P = Record<string, string>>(handler: (ctx: StaffContext<P>) => Promise<unknown>) {
  return async (request: NextRequest, context: { params?: P | Promise<P> } = {}) => {
    try {
      const session = await readSession(request);
      if (!session) return json({ error: 'Tu sesión expiró. Vuelve a ingresar.' }, 401);
      if (!['GET', 'HEAD'].includes(request.method) && !sameOrigin(request)) {
        return json({ error: 'Origen no permitido' }, 403);
      }
      const repo = getRepo();
      if (!repo) return json({ error: 'El sistema no está configurado (faltan las claves de Supabase).' }, 503);
      const staff = await activeStaff(repo, session);
      if (!staff) return json({ error: 'Tu sesión ya no es válida. Vuelve a ingresar.' }, 401);
      const permiso = permisoDeRuta(request.nextUrl.pathname);
      if (permiso && !puede(staff.role, permiso)) return json({ error: SIN_PERMISO[permiso] }, 403);
      const params = (await Promise.resolve(context.params ?? ({} as P))) as P;
      const current = { ...session, email: staff.email, name: staff.name, role: staff.role };
      const result = await handler({ request, params, session: current, staff, repo });
      return result instanceof Response ? result : json(result ?? { ok: true });
    } catch (error) {
      return errorResponse(error);
    }
  };
}

/** Ruta pública que necesita la base de datos (reserva en línea, publicaciones). */
export function publicRoute<P = Record<string, string>>(
  handler: (ctx: { request: NextRequest; params: P; repo: Repository }) => Promise<unknown>,
  unavailable: () => Response = () => json({ error: 'No disponible en este momento' }, 503)
) {
  return async (request: NextRequest, context: { params?: P | Promise<P> } = {}) => {
    try {
      const repo = getRepo();
      if (!repo) return unavailable();
      const params = (await Promise.resolve(context.params ?? ({} as P))) as P;
      const result = await handler({ request, params, repo });
      return result instanceof Response ? result : json(result ?? { ok: true });
    } catch (error) {
      return errorResponse(error);
    }
  };
}

/** Límite simple de intentos por clave (memoria del servidor; frena ataques de fuerza bruta). */
const attempts = new Map<string, { count: number; resetAt: number }>();
export function rateLimit(key: string, max: number, windowMs: number): boolean {
  const now = Date.now();
  const entry = attempts.get(key);
  if (!entry || entry.resetAt < now) {
    attempts.set(key, { count: 1, resetAt: now + windowMs });
    return true;
  }
  entry.count += 1;
  return entry.count <= max;
}
export function clearRateLimit(key: string) {
  attempts.delete(key);
}

export function clientIp(request: NextRequest): string {
  return request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || request.headers.get('x-real-ip') || 'local';
}
