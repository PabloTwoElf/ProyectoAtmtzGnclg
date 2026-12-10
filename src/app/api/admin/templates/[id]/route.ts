import { notFound } from '@/server/errors';
import { staffRoute } from '@/server/http';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export const DELETE = staffRoute<{ id: string }>(async ({ params, repo }) => {
  if (!(await repo.deleteTemplate(params.id))) throw notFound('Plantilla no encontrada');
  return { ok: true };
});
