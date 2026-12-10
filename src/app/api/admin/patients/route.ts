import { patientInputSchema } from '@/lib/medical/schemas';
import { json, parseJson, staffRoute } from '@/server/http';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

/** Lista y búsqueda: GET /api/admin/patients?q=perez&archived=1 */
export const GET = staffRoute(async ({ request, repo }) => {
  const { searchParams } = request.nextUrl;
  const patients = await repo.listPatients({
    q: searchParams.get('q')?.slice(0, 80) ?? '',
    archived: searchParams.get('archived') === '1',
    limit: Math.min(Number(searchParams.get('limit')) || 200, 500),
  });
  return { patients };
});

export const POST = staffRoute(async ({ request, repo }) => {
  const input = await parseJson(request, patientInputSchema);
  const patient = await repo.createPatient(input);
  return json({ patient }, 201);
});
