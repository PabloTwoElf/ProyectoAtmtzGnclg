/**
 * Cifrado de secretos guardados en la base (p. ej. el permiso de Google Calendar).
 * AES-256-GCM con una clave derivada de AUTH_SECRET: si alguien lee la tabla, no obtiene el token.
 * Si AUTH_SECRET cambia, lo cifrado deja de poder leerse (hay que volver a conectar).
 */
import { createCipheriv, createDecipheriv, hkdfSync, randomBytes } from 'node:crypto';
import { authSecret } from '@/lib/data-mode';

const VERSION = 'v1';

function keyFor(purpose: string, secret: string): Buffer {
  return Buffer.from(hkdfSync('sha256', secret, 'gyneac', purpose, 32));
}

export function encryptSecret(plain: string, purpose: string, secret: string | null = authSecret()): string {
  if (!secret) throw new Error('Falta AUTH_SECRET para cifrar');
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', keyFor(purpose, secret), iv);
  const body = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()]);
  return [VERSION, iv.toString('base64url'), cipher.getAuthTag().toString('base64url'), body.toString('base64url')].join('.');
}

/** null si no se puede descifrar (otra clave, texto alterado o formato desconocido). */
export function decryptSecret(sealed: string, purpose: string, secret: string | null = authSecret()): string | null {
  const parts = sealed.split('.');
  if (!secret || parts.length !== 4 || parts[0] !== VERSION) return null;
  try {
    const decipher = createDecipheriv('aes-256-gcm', keyFor(purpose, secret), Buffer.from(parts[1], 'base64url'));
    decipher.setAuthTag(Buffer.from(parts[2], 'base64url'));
    return Buffer.concat([decipher.update(Buffer.from(parts[3], 'base64url')), decipher.final()]).toString('utf8');
  } catch {
    return null;
  }
}
