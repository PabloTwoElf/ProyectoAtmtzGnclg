import { prescriptionInputSchema } from '@/lib/medical/schemas';
import { notFound } from '@/server/errors';
import { json, parseJson, staffRoute } from '@/server/http';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export const GET = staffRoute(async ({ request, repo }) => {
  const patientId = request.nextUrl.searchParams.get('patientId') || undefined;
  return { prescriptions: await repo.listPrescriptions({ patientId, limit: 60 }) };
});

export const POST = staffRoute(async ({ request, repo, session }) => {
  const input = await parseJson(request, prescriptionInputSchema);
  if (!(await repo.getPatient(input.patientId))) throw notFound('Paciente no encontrada');
  const prescription = await repo.createPrescription(input, session.email);
  return json({ prescription }, 201);
});
