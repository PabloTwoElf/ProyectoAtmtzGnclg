/**
 * Roles del panel y qué puede hacer cada uno.
 * Se usa en el servidor (la API rechaza lo que el rol no permite) y en el navegador
 * (el menú y las fichas solo muestran lo que la persona puede usar).
 */
import { z } from 'zod';

export const STAFF_ROLES = ['admin', 'doctor', 'asistente'] as const;
export type StaffRole = (typeof STAFF_ROLES)[number];

export const ROLE_LABEL: Record<StaffRole, string> = {
  admin: 'Administrador',
  doctor: 'Doctor',
  asistente: 'Asistente',
};

export const ROLE_DESCRIPTION: Record<StaffRole, string> = {
  admin: 'Todo el panel y además el equipo: da y quita accesos.',
  doctor: 'Todo el panel: agenda, pacientes, consultas, recetas, cobros y publicaciones.',
  asistente: 'Agenda, pacientes, cobros y publicaciones. No ve las consultas, los archivos ni las recetas.',
};

/**
 * equipo: dar y quitar accesos · clinica: consultas, archivos, recetas y plantillas ·
 * google: conectar y configurar Google Calendar del consultorio
 */
export type Permiso = 'equipo' | 'clinica' | 'google';

export function puede(role: StaffRole | null | undefined, permiso: Permiso): boolean {
  if (permiso === 'equipo') return role === 'admin';
  return role === 'admin' || role === 'doctor';
}

export const SIN_PERMISO: Record<Permiso, string> = {
  equipo: 'Solo un administrador puede gestionar el equipo.',
  clinica: 'Tu cuenta de asistente no tiene acceso a la historia clínica ni a las recetas.',
  google: 'Solo el doctor o un administrador pueden conectar Google Calendar.',
};

/** Rutas protegidas por permiso: un solo sitio para la API y las páginas, para que ninguna quede abierta por olvido. */
const RUTAS: Array<[RegExp, Permiso]> = [
  [/^\/(api\/)?admin\/equipo(\/|$)/, 'equipo'],
  [/^\/admin\/recetas(\/|$)/, 'clinica'],
  [/^\/api\/admin\/(evolutions|attachments|prescriptions|templates|membrete)(\/|$)/, 'clinica'],
  [/^\/api\/admin\/patients\/[^/]+\/(evolutions|attachments)(\/|$)/, 'clinica'],
  [/^\/api\/admin\/google(\/|$)/, 'google'],
];

export function permisoDeRuta(pathname: string): Permiso | null {
  for (const [pattern, permiso] of RUTAS) if (pattern.test(pathname)) return permiso;
  return null;
}

// ---------------------------------------------------------------------------
// Contraseñas (mismas reglas que herramientas/lib/clave.mjs)
// ---------------------------------------------------------------------------

export const PASSWORD_MIN = 10;

export function passwordProblem(password: string): string | null {
  if (password.length < PASSWORD_MIN) return `Usa al menos ${PASSWORD_MIN} caracteres.`;
  if (password.length > 200) return 'Es demasiado larga (máximo 200 caracteres).';
  if (!/[a-zA-ZÀ-ÿ]/.test(password) || !/\d/.test(password)) return 'Combina letras y números.';
  return null;
}

const newPassword = z.string().superRefine((value, ctx) => {
  const problem = passwordProblem(value);
  if (problem) ctx.addIssue({ code: z.ZodIssueCode.custom, message: problem });
});

export const changePasswordSchema = z.object({
  actual: z.string().max(200).default(''),
  nueva: newPassword,
});

const name = z.string().trim().min(2, 'Escribe el nombre').max(120, 'Nombre demasiado largo');

export const staffCreateSchema = z.object({
  name,
  email: z.string().trim().toLowerCase().email('Escribe un correo válido').max(255),
  role: z.enum(STAFF_ROLES, { errorMap: () => ({ message: 'Elige un rol' }) }),
});

export const staffPatchSchema = z
  .object({
    name: name.optional(),
    role: z.enum(STAFF_ROLES).optional(),
    active: z.boolean().optional(),
    resetPassword: z.literal(true).optional(),
  })
  .refine((patch) => Object.values(patch).some((value) => value !== undefined), { message: 'No hay cambios' });

export type StaffCreateInput = z.infer<typeof staffCreateSchema>;
export type StaffPatchInput = z.infer<typeof staffPatchSchema>;
