/**
 * Hash de contraseñas con scrypt: MISMO formato que src/server/auth/password.ts
 *   scrypt$N$r$p$salBase64$hashBase64
 */
import { randomBytes, scrypt } from 'node:crypto';

const N = 16384;
const R = 8;
const P = 1;
const KEY_LENGTH = 32;

export function hashPassword(password) {
  const salt = randomBytes(16);
  return new Promise((resolve, reject) => {
    scrypt(password, salt, KEY_LENGTH, { N, r: R, p: P, maxmem: 64 * 1024 * 1024 }, (error, key) =>
      error ? reject(error) : resolve(`scrypt$${N}$${R}$${P}$${salt.toString('base64')}$${key.toString('base64')}`)
    );
  });
}

/** Reglas mínimas para la contraseña del panel. Devuelve el problema o null. */
export function passwordProblem(password) {
  if (password.length < 10) return 'Usa al menos 10 caracteres.';
  if (!/[a-zA-Z]/.test(password) || !/\d/.test(password)) return 'Combina letras y números.';
  return null;
}
