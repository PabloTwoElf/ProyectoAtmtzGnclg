/**
 * Reglas del equipo: dar acceso, cambiar rol, quitar acceso y contraseñas temporales.
 * Siempre queda al menos un administrador activo, y nadie se quita el acceso ni el rol a sí mismo.
 */
import type { StaffCreateInput, StaffPatchInput } from '@/lib/auth/roles';
import type { StaffMember } from '@/lib/medical/types';
import { hashPassword, temporaryPassword } from './auth/password';
import { forgetStaff } from './auth/staff';
import type { Repository, StaffChange } from './db/repository';
import { badRequest, notFound } from './errors';

export interface StaffResult {
  member: StaffMember;
  /** Contraseña temporal: solo vuelve en esta respuesta, nunca se guarda en claro. */
  password?: string;
}

export async function darAcceso(repo: Repository, input: StaffCreateInput): Promise<StaffResult> {
  const password = temporaryPassword();
  const member = await repo.createStaff({ ...input, passwordHash: await hashPassword(password), mustChangePassword: true });
  return { member, password };
}

export async function cambiarMiembro(repo: Repository, actorId: string, id: string, patch: StaffPatchInput): Promise<StaffResult> {
  const target = await repo.getStaff(id);
  if (!target) throw notFound('No encontré esa cuenta');

  if (id === actorId) {
    if (patch.role && patch.role !== target.role) throw badRequest('No puedes cambiar tu propio rol: pídeselo a otro administrador.');
    if (patch.active === false) throw badRequest('No puedes quitarte el acceso a ti mismo.');
    if (patch.resetPassword) throw badRequest('Para tu propia contraseña usa "Cambiar contraseña".');
  }

  const leavesAdmin = target.role === 'admin' && target.active && ((patch.role && patch.role !== 'admin') || patch.active === false);
  if (leavesAdmin) {
    const others = (await repo.listStaff()).filter((s) => s.role === 'admin' && s.active && s.id !== id);
    if (!others.length) throw badRequest('Debe quedar al menos un administrador con acceso.');
  }

  const change: StaffChange = {};
  if (patch.name !== undefined) change.name = patch.name;
  if (patch.role !== undefined) change.role = patch.role;
  if (patch.active !== undefined) change.active = patch.active;
  let password: string | undefined;
  if (patch.resetPassword) {
    password = temporaryPassword();
    change.passwordHash = await hashPassword(password);
    change.mustChangePassword = true;
  }

  const member = await repo.updateStaff(id, change);
  if (!member) throw notFound('No encontré esa cuenta');
  forgetStaff(id);
  return password ? { member, password } : { member };
}
