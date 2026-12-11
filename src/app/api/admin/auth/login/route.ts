import type { NextRequest } from 'next/server';
import { loginSchema } from '@/lib/medical/schemas';
import { authSecret } from '@/lib/data-mode';
import { signSession } from '@/lib/auth/session-token';
import { dummyPasswordHash, passwordVersion, verifyPassword } from '@/server/auth/password';
import { forgetStaff } from '@/server/auth/staff';
import { getRepo } from '@/server/db';
import { clearRateLimit, clientIp, errorResponse, json, parseJson, rateLimit, setSessionCookie } from '@/server/http';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const WINDOW = 15 * 60 * 1000;

export async function POST(request: NextRequest) {
  try {
    const origin = request.headers.get('origin');
    if (origin && new URL(origin).host !== (request.headers.get('x-forwarded-host') ?? request.headers.get('host'))) {
      return json({ error: 'Origen no permitido' }, 403);
    }
    if (!rateLimit(`login-ip:${clientIp(request)}`, 10, WINDOW)) {
      return json({ error: 'Demasiados intentos. Espera 15 minutos e intenta de nuevo.' }, 429);
    }

    const repo = getRepo();
    const secret = authSecret();
    if (!repo) return json({ error: 'El sistema no está configurado: faltan las claves de Supabase.' }, 503);
    if (!secret) return json({ error: 'Falta AUTH_SECRET en el servidor (npm run configurar).' }, 503);

    const { email, password } = await parseJson(request, loginSchema);
    if (!rateLimit(`login-email:${email}`, 8, WINDOW)) {
      return json({ error: 'Demasiados intentos con este correo. Espera 15 minutos.' }, 429);
    }

    const user = await repo.findStaffByEmail(email);
    // Siempre se verifica una contraseña (aunque el correo no exista) para no revelar qué correos están registrados
    const valid = await verifyPassword(password, user?.passwordHash ?? (await dummyPasswordHash()));
    if (!user || !user.active || !valid) {
      return json({ error: 'Correo o contraseña incorrectos.' }, 401);
    }

    clearRateLimit(`login-email:${email}`);
    forgetStaff(user.id);
    const token = await signSession(
      { sub: user.id, email: user.email, name: user.name, role: user.role, pv: passwordVersion(user.passwordHash) },
      secret
    );
    await repo.touchStaffLogin(user.id).catch(() => undefined);

    const response = json({
      user: { name: user.name, email: user.email, role: user.role, mustChangePassword: user.mustChangePassword },
    });
    return setSessionCookie(response, request, token);
  } catch (error) {
    return errorResponse(error);
  }
}
