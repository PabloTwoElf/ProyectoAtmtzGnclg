import { evolutionInputSchema } from '@/lib/medical/schemas';
import { notFound } from '@/server/errors';
import { parseJson, staffRoute } from '@/server/http';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export const PATCH = staffRoute<{ id: string }>(async ({ request, params, repo }) => {
  const input = await parseJson(request, evolutionInputSchema);
  const evolution = await repo.updateEvolution(params.id, input);
  if (!evolution) throw notFound('Evolución no encontrada');
  return { evolution };
});

export const DELETE = staffRoute<{ id: string }>(async ({ params, repo }) => {
  if (!(await repo.deleteEvolution(params.id))) throw notFound('Evolución no encontrada');
  return { ok: true };
});
