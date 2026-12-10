import { notFound } from '@/server/errors';
import { staffRoute } from '@/server/http';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export const DELETE = staffRoute<{ id: string }>(async ({ params, repo }) => {
  if (!(await repo.deletePost(params.id))) throw notFound('Publicación no encontrada');
  return { ok: true };
});
