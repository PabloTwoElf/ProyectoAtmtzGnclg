import { describe, expect, it } from 'vitest';
import { signSession, verifySession } from './session-token';

const SECRET = 'x'.repeat(40);
const USER = { sub: 'u1', email: 'doctor@demo.local', name: 'Doctor', role: 'doctor' as const };

describe('sesión firmada', () => {
  it('firma y verifica', async () => {
    const token = await signSession(USER, SECRET);
    expect(await verifySession(token, SECRET)).toMatchObject(USER);
  });

  it('rechaza firma alterada, otra clave o token vencido', async () => {
    const token = await signSession(USER, SECRET);
    const [body, sig] = token.split('.');
    const forged = Buffer.from(JSON.stringify({ ...USER, role: 'doctor', exp: 9999999999 })).toString('base64url');
    expect(await verifySession(`${forged}.${sig}`, SECRET)).toBeNull();
    expect(await verifySession(`${body}.${sig}x`, SECRET)).toBeNull();
    expect(await verifySession(token, 'y'.repeat(40))).toBeNull();
    expect(await verifySession(token, SECRET, Date.now() + 13 * 3600 * 1000)).toBeNull();
    expect(await verifySession(token, null)).toBeNull();
    expect(await verifySession('basura', SECRET)).toBeNull();
  });
});
