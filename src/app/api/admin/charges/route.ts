import { chargeInputSchema, chargeQuerySchema } from '@/lib/medical/schemas';
import { badRequest } from '@/server/errors';
import { json, parse, parseJson, staffRoute } from '@/server/http';
import { getSriProvider } from '@/server/sri';
import { EMISOR } from '@/config/clinic';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

/** Cobros entre dos fechas (inclusive): GET /api/admin/charges?from=2026-12-01&to=2026-12-31 */
export const GET = staffRoute(async ({ request, repo }) => {
  const { searchParams } = request.nextUrl;
  const query = parse(chargeQuerySchema, {
    from: searchParams.get('from'),
    to: searchParams.get('to'),
    patientId: searchParams.get('patientId') || undefined,
  });
  if (query.from > query.to) throw badRequest('La fecha inicial es posterior a la final');
  return {
    charges: await repo.listCharges(query),
    // Datos del emisor para la pre-factura en PDF (el navegador no ve estas variables de entorno)
    emisor: {
      ruc: EMISOR.ruc,
      razonSocial: EMISOR.razonSocial,
      nombreComercial: EMISOR.nombreComercial,
      direccionMatriz: EMISOR.direccionMatriz,
      obligadoContabilidad: EMISOR.obligadoContabilidad,
    },
    sriConectado: getSriProvider().configurado(),
  };
});

export const POST = staffRoute(async ({ request, repo }) => {
  const input = await parseJson(request, chargeInputSchema);
  if (input.patientId && !(await repo.getPatient(input.patientId))) throw badRequest('Esa paciente no existe');
  return json({ charge: await repo.createCharge(input) }, 201);
});
