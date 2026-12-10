import { notFound } from '@/server/errors';
import { staffRoute } from '@/server/http';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export const DELETE = staffRoute<{ id: string }>(async ({ params, repo }) => {
  if (!(await repo.deleteBlock(params.id))) throw notFound('Bloqueo no encontrado');
  return { ok: true };
});
