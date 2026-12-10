import { notFound } from '@/server/errors';
import { staffRoute } from '@/server/http';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export const GET = staffRoute<{ id: string }>(async ({ params, repo }) => {
  const prescription = await repo.getPrescription(params.id);
  if (!prescription) throw notFound('Receta no encontrada');
  return { prescription };
});

export const DELETE = staffRoute<{ id: string }>(async ({ params, repo }) => {
  if (!(await repo.deletePrescription(params.id))) throw notFound('Receta no encontrada');
  return { ok: true };
});
