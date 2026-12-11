/** Equipo del consultorio (solo administradores: ver src/lib/auth/roles.ts). */
import { staffCreateSchema } from '@/lib/auth/roles';
import { parseJson, staffRoute } from '@/server/http';
import { darAcceso } from '@/server/equipo';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export const GET = staffRoute(async ({ repo }) => ({ staff: await repo.listStaff() }));

/** Da acceso a una persona: crea su cuenta con una contraseña temporal que se muestra una sola vez. */
export const POST = staffRoute(async ({ request, repo }) => darAcceso(repo, await parseJson(request, staffCreateSchema)));
