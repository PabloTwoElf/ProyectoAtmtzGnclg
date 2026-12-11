/**
 * Cambiar la contraseña propia. Pide la actual, salvo cuando se entró con una temporal.
 * Al guardarla, las sesiones abiertas en otros dispositivos dejan de valer; esta sigue abierta.
 */
import { changePasswordSchema } from '@/lib/auth/roles';
import { authSecret } from '@/lib/data-mode';
import { signSession } from '@/lib/auth/session-token';
import { hashPassword, passwordVersion, verifyPassword } from '@/server/auth/password';
import { forgetStaff } from '@/server/auth/staff';
import { badRequest, notFound } from '@/server/errors';
import { clearRateLimit, json, parseJson, rateLimit, setSessionCookie, staffRoute } from '@/server/http';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const WINDOW = 15 * 60 * 1000;
const fieldError = (field: string, message: string) => badRequest(message, { fields: { [field]: [message] } });

export const POST = staffRoute(async ({ request, repo, staff }) => {
  const secret = authSecret();
  if (!secret) return json({ error: 'Falta AUTH_SECRET en el servidor.' }, 503);
  const { actual, nueva } = await parseJson(request, changePasswordSchema);
  const user = await repo.getStaff(staff.id);
  if (!user) throw notFound('No encontré tu cuenta');

  if (!user.mustChangePassword) {
    if (!actual) throw fieldError('actual', 'Escribe tu contraseña actual.');
    if (!rateLimit(`clave:${user.id}`, 5, WINDOW)) {
      return json({ error: 'Demasiados intentos. Espera 15 minutos e intenta de nuevo.' }, 429);
    }
    if (!(await verifyPassword(actual, user.passwordHash))) throw fieldError('actual', 'La contraseña actual no es correcta.');
    clearRateLimit(`clave:${user.id}`);
  }
  if (await verifyPassword(nueva, user.passwordHash)) throw fieldError('nueva', 'La nueva contraseña debe ser distinta de la actual.');

  const passwordHash = await hashPassword(nueva);
  await repo.updateStaff(user.id, { passwordHash, ...(user.mustChangePassword ? { mustChangePassword: false } : {}) });
  forgetStaff(user.id);

  const token = await signSession(
    { sub: user.id, email: user.email, name: user.name, role: user.role, pv: passwordVersion(passwordHash) },
    secret
  );
  return setSessionCookie(json({ ok: true }), request, token);
});
