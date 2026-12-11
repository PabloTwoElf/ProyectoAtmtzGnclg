/**
 * Equipo sobre el repositorio local (carpeta temporal): dar acceso, roles, contraseñas temporales
 * y que una sesión deje de valer al quitar el acceso o cambiar la contraseña.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import type { SessionPayload } from '@/lib/auth/session-token';
import type { Repository } from './db/repository';

const dir = mkdtempSync(path.join(tmpdir(), 'gyneac-equipo-'));
process.env.LOCAL_DATA_DIR = dir;
delete process.env.ADMIN_EMAIL;
delete process.env.ADMIN_PASSWORD;

let repo: Repository;
let equipo: typeof import('./equipo');
let auth: typeof import('./auth/staff');
let pw: typeof import('./auth/password');
let adminId: string;

const sessionOf = (user: { id: string; email: string; name: string; role: SessionPayload['role']; passwordHash: string }): SessionPayload => ({
  sub: user.id,
  email: user.email,
  name: user.name,
  role: user.role,
  pv: pw.passwordVersion(user.passwordHash),
  iat: 0,
  exp: 0,
});

beforeAll(async () => {
  const { LocalRepository } = await import('./db/local');
  repo = new LocalRepository();
  equipo = await import('./equipo');
  auth = await import('./auth/staff');
  pw = await import('./auth/password');
  adminId = (await repo.findStaffByEmail('doctor@demo.local'))!.id;
});
afterAll(() => rmSync(dir, { recursive: true, force: true }));

describe('equipo', () => {
  it('genera contraseñas temporales fáciles de dictar y válidas', () => {
    for (let i = 0; i < 50; i++) {
      const temp = pw.temporaryPassword();
      expect(temp).toMatch(/^[a-z2-9]{4}-[a-z2-9]{4}-[a-z2-9]{4}$/);
      expect(temp).toMatch(/\d/);
      expect(temp).toMatch(/[a-z]/);
    }
  });

  it('el primer usuario es administrador', async () => {
    expect(await repo.listStaff()).toEqual([expect.objectContaining({ email: 'doctor@demo.local', role: 'admin', active: true })]);
    expect((await repo.listStaff())[0]).not.toHaveProperty('passwordHash');
  });

  it('da acceso con una contraseña temporal que obliga a crear otra', async () => {
    const { member, password } = await equipo.darAcceso(repo, { name: 'Ana Pérez', email: 'ana@correo.com', role: 'asistente' });
    expect(member).toMatchObject({ email: 'ana@correo.com', role: 'asistente', active: true, mustChangePassword: true });
    expect(member).not.toHaveProperty('passwordHash');
    const stored = (await repo.findStaffByEmail('ana@correo.com'))!;
    expect(await pw.verifyPassword(password!, stored.passwordHash)).toBe(true);
    await expect(equipo.darAcceso(repo, { name: 'Otra', email: 'ana@correo.com', role: 'doctor' })).rejects.toMatchObject({ status: 409 });
  });

  it('no deja que un administrador se quite el acceso o el rol a sí mismo', async () => {
    await expect(equipo.cambiarMiembro(repo, adminId, adminId, { role: 'doctor' })).rejects.toMatchObject({ status: 400 });
    await expect(equipo.cambiarMiembro(repo, adminId, adminId, { active: false })).rejects.toMatchObject({ status: 400 });
    await expect(equipo.cambiarMiembro(repo, adminId, adminId, { resetPassword: true })).rejects.toMatchObject({ status: 400 });
  });

  it('siempre deja al menos un administrador activo', async () => {
    const ana = (await repo.findStaffByEmail('ana@correo.com'))!;
    await expect(equipo.cambiarMiembro(repo, ana.id, adminId, { role: 'doctor' })).rejects.toThrow(/al menos un administrador/);
    await expect(equipo.cambiarMiembro(repo, ana.id, adminId, { active: false })).rejects.toThrow(/al menos un administrador/);
    const { member } = await equipo.cambiarMiembro(repo, adminId, ana.id, { role: 'admin' });
    expect(member.role).toBe('admin');
    const { member: back } = await equipo.cambiarMiembro(repo, adminId, ana.id, { role: 'asistente' });
    expect(back.role).toBe('asistente');
  });

  it('la sesión deja de valer al quitar el acceso y vuelve al devolverlo', async () => {
    const ana = (await repo.findStaffByEmail('ana@correo.com'))!;
    const session = sessionOf(ana);
    expect(await auth.activeStaff(repo, session)).toMatchObject({ id: ana.id, role: 'asistente', mustChangePassword: true });
    await equipo.cambiarMiembro(repo, adminId, ana.id, { active: false });
    expect(await auth.activeStaff(repo, session)).toBeNull();
    await equipo.cambiarMiembro(repo, adminId, ana.id, { active: true });
    expect(await auth.activeStaff(repo, session)).not.toBeNull();
  });

  it('una contraseña temporal nueva invalida la anterior y las sesiones abiertas', async () => {
    const before = (await repo.findStaffByEmail('ana@correo.com'))!;
    const session = sessionOf(before);
    const { member, password } = await equipo.cambiarMiembro(repo, adminId, before.id, { resetPassword: true });
    expect(member.mustChangePassword).toBe(true);
    const after = (await repo.findStaffByEmail('ana@correo.com'))!;
    expect(await pw.verifyPassword(password!, after.passwordHash)).toBe(true);
    expect(after.passwordHash).not.toBe(before.passwordHash);
    expect(await auth.activeStaff(repo, session)).toBeNull();
    expect(await auth.activeStaff(repo, sessionOf(after))).not.toBeNull();
  });

  it('una sesión sin huella de contraseña (anterior a este cambio) ya no vale', async () => {
    const admin = (await repo.getStaff(adminId))!;
    expect(await auth.activeStaff(repo, { ...sessionOf(admin), pv: undefined })).toBeNull();
  });
});
