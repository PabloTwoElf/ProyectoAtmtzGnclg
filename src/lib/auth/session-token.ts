/**
 * Sesión del panel: token firmado con HMAC-SHA256 (Web Crypto).
 * Funciona igual en el middleware (Edge) y en las rutas de la API (Node).
 *
 * Formato: base64url(JSON del contenido) "." base64url(firma)
 */

import type { StaffRole } from './roles';

export const SESSION_COOKIE = 'gyneac_session';
export const SESSION_HOURS = 12;

export interface SessionPayload {
  sub: string;
  email: string;
  name: string;
  role: StaffRole;
  /** Huella de la contraseña: si la contraseña cambia, las demás sesiones dejan de valer. */
  pv?: string;
  /** segundos desde 1970 */
  iat: number;
  exp: number;
}

const encoder = new TextEncoder();

function toBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(text: string): Uint8Array<ArrayBuffer> {
  let base64 = text.replace(/-/g, '+').replace(/_/g, '/');
  while (base64.length % 4) base64 += '=';
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

async function hmacKey(secret: string): Promise<CryptoKey> {
  return crypto.subtle.importKey('raw', encoder.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, [
    'sign',
    'verify',
  ]);
}

export async function signSession(
  user: Pick<SessionPayload, 'sub' | 'email' | 'name' | 'role' | 'pv'>,
  secret: string,
  now: number = Date.now()
): Promise<string> {
  const iat = Math.floor(now / 1000);
  const payload: SessionPayload = { ...user, iat, exp: iat + SESSION_HOURS * 3600 };
  const body = toBase64Url(encoder.encode(JSON.stringify(payload)));
  const signature = new Uint8Array(await crypto.subtle.sign('HMAC', await hmacKey(secret), encoder.encode(body)));
  return `${body}.${toBase64Url(signature)}`;
}

/** Devuelve el contenido si la firma es válida y no ha expirado; si no, null. */
export async function verifySession(
  token: string | undefined | null,
  secret: string | null,
  now: number = Date.now()
): Promise<SessionPayload | null> {
  if (!token || !secret) return null;
  const parts = token.split('.');
  if (parts.length !== 2 || !parts[0] || !parts[1]) return null;
  try {
    // crypto.subtle.verify compara en tiempo constante
    const valid = await crypto.subtle.verify(
      'HMAC',
      await hmacKey(secret),
      fromBase64Url(parts[1]),
      encoder.encode(parts[0])
    );
    if (!valid) return null;
    const payload = JSON.parse(new TextDecoder().decode(fromBase64Url(parts[0]))) as SessionPayload;
    if (typeof payload.exp !== 'number' || payload.exp * 1000 <= now) return null;
    if (typeof payload.sub !== 'string' || typeof payload.email !== 'string') return null;
    return payload;
  } catch {
    return null;
  }
}
