/**
 * Quién está usando el panel, según la base (no solo según la cookie):
 * si a alguien le quitan el acceso, le cambian el rol o cambia su contraseña,
 * se nota en menos de 30 segundos aunque su sesión siga firmada.
 */
import type { SessionPayload } from '@/lib/auth/session-token';
import type { StaffRole, StaffUser } from '@/lib/medical/types';
import type { Repository } from '@/server/db';
import { passwordVersion } from './password';

const TTL_MS = 30_000;
const cache = new Map<string, { at: number; user: Promise<StaffUser | null> }>();

export interface ActiveStaff {
  id: string;
  email: string;
  name: string;
  role: StaffRole;
  mustChangePassword: boolean;
}

/** null = la sesión ya no vale (cuenta desactivada o borrada, o la contraseña cambió). */
export async function activeStaff(repo: Repository, session: SessionPayload): Promise<ActiveStaff | null> {
  const now = Date.now();
  let entry = cache.get(session.sub);
  if (!entry || now - entry.at > TTL_MS) {
    const user = repo.getStaff(session.sub).catch((error) => {
      cache.delete(session.sub);
      throw error;
    });
    entry = { at: now, user };
    cache.set(session.sub, entry);
  }
  const user = await entry.user;
  if (!user || !user.active || !session.pv || session.pv !== passwordVersion(user.passwordHash)) return null;
  return { id: user.id, email: user.email, name: user.name, role: user.role, mustChangePassword: user.mustChangePassword };
}

/** Tras cambiar una cuenta, la próxima petición vuelve a leerla de la base. */
export function forgetStaff(id: string) {
  cache.delete(id);
}
