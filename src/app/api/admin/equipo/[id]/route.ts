/** Cambiar rol o nombre, quitar o devolver el acceso, o generar otra contraseña temporal (solo administradores). */
import { staffPatchSchema } from '@/lib/auth/roles';
import { notFound } from '@/server/errors';
import { parseJson, staffRoute } from '@/server/http';
import { cambiarMiembro } from '@/server/equipo';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const PATCH = staffRoute<{ id: string }>(async ({ request, params, repo, staff }) => {
  if (!UUID.test(params.id)) throw notFound('No encontré esa cuenta');
  return cambiarMiembro(repo, staff.id, params.id, await parseJson(request, staffPatchSchema));
});
