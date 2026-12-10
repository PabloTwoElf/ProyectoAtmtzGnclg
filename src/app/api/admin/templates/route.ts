import { templateInputSchema } from '@/lib/medical/schemas';
import { json, parseJson, staffRoute } from '@/server/http';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

/** Plantillas de recetas frecuentes. */
export const GET = staffRoute(async ({ repo }) => ({ templates: await repo.listTemplates() }));

export const POST = staffRoute(async ({ request, repo }) => {
  const input = await parseJson(request, templateInputSchema);
  return json({ template: await repo.createTemplate(input) }, 201);
});
