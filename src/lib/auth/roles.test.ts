import { describe, expect, it } from 'vitest';
import { changePasswordSchema, passwordProblem, permisoDeRuta, puede, staffCreateSchema, staffPatchSchema } from './roles';

describe('roles y permisos', () => {
  it('cada rol puede lo suyo', () => {
    expect(puede('admin', 'equipo')).toBe(true);
    expect(puede('admin', 'clinica')).toBe(true);
    expect(puede('doctor', 'equipo')).toBe(false);
    expect(puede('doctor', 'clinica')).toBe(true);
    expect(puede('asistente', 'equipo')).toBe(false);
    expect(puede('asistente', 'clinica')).toBe(false);
    expect(puede(undefined, 'clinica')).toBe(false);
    expect(puede('admin', 'google')).toBe(true);
    expect(puede('doctor', 'google')).toBe(true);
    expect(puede('asistente', 'google')).toBe(false);
  });

  it('protege las rutas de equipo y de historia clínica, y deja libres las demás', () => {
    const casos: Array<[string, string | null]> = [
      ['/admin/equipo', 'equipo'],
      ['/api/admin/equipo', 'equipo'],
      ['/api/admin/equipo/5e0e0000-0000-4000-8000-0000000000d1', 'equipo'],
      ['/admin/recetas', 'clinica'],
      ['/admin/recetas/hoja', 'clinica'],
      ['/api/admin/prescriptions', 'clinica'],
      ['/api/admin/prescriptions/abc', 'clinica'],
      ['/api/admin/templates/abc', 'clinica'],
      ['/api/admin/evolutions/abc', 'clinica'],
      ['/api/admin/attachments/abc', 'clinica'],
      ['/api/admin/membrete', 'clinica'],
      ['/api/admin/patients/abc/evolutions', 'clinica'],
      ['/api/admin/patients/abc/attachments', 'clinica'],
      ['/api/admin/google', 'google'],
      ['/api/admin/google/conectar', 'google'],
      ['/api/admin/google/callback', 'google'],
      ['/api/admin/google/sincronizar', 'google'],
      ['/api/admin/avisos', null],
      ['/api/admin/avisos/prueba', null],
      ['/admin/ajustes', null],
      ['/api/admin/patients', null],
      ['/api/admin/patients/abc', null],
      ['/api/admin/charges', null],
      ['/api/admin/agenda', null],
      ['/api/admin/autocompletar', null],
      ['/api/admin/cuenta/clave', null],
      ['/admin/pacientes/abc', null],
      ['/admin/recetasx', null],
      ['/admin/equipos', null],
    ];
    for (const [ruta, permiso] of casos) expect([ruta, permisoDeRuta(ruta)]).toEqual([ruta, permiso]);
  });

  it('exige contraseñas de al menos 10 caracteres con letras y números', () => {
    expect(passwordProblem('corta1')).toMatch(/10 caracteres/);
    expect(passwordProblem('solamenteletras')).toMatch(/letras y números/);
    expect(passwordProblem('1234567890')).toMatch(/letras y números/);
    expect(passwordProblem('Consultorio2026')).toBeNull();
    expect(passwordProblem('ñandúpájaro7')).toBeNull();
    expect(changePasswordSchema.safeParse({ nueva: 'corta' }).success).toBe(false);
    expect(changePasswordSchema.parse({ nueva: 'Consultorio2026' })).toEqual({ actual: '', nueva: 'Consultorio2026' });
  });

  it('valida el alta y los cambios del equipo', () => {
    expect(staffCreateSchema.parse({ name: ' Ana ', email: ' Ana@Correo.COM ', role: 'asistente' })).toEqual({
      name: 'Ana',
      email: 'ana@correo.com',
      role: 'asistente',
    });
    expect(staffCreateSchema.safeParse({ name: 'Ana', email: 'ana@correo.com', role: 'jefe' }).success).toBe(false);
    expect(staffPatchSchema.safeParse({}).success).toBe(false);
    expect(staffPatchSchema.safeParse({ resetPassword: true }).success).toBe(true);
  });
});
