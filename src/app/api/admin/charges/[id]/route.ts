import { chargePatchSchema } from '@/lib/medical/schemas';
import { conflict, notFound } from '@/server/errors';
import { parseJson, staffRoute } from '@/server/http';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export const PATCH = staffRoute<{ id: string }>(async ({ request, params, repo }) => {
  const patch = await parseJson(request, chargePatchSchema);
  const current = await repo.getCharge(params.id);
  if (!current) throw notFound('Cobro no encontrado');
  if (current.invoiceStatus === 'AUTORIZADA' && (patch.amount !== undefined || patch.billing !== undefined || patch.concept !== undefined)) {
    throw conflict('Este cobro ya tiene factura autorizada por el SRI: no se puede cambiar el monto, el concepto ni los datos de facturación.');
  }
  return { charge: await repo.updateCharge(params.id, patch) };
});

export const DELETE = staffRoute<{ id: string }>(async ({ params, repo }) => {
  const current = await repo.getCharge(params.id);
  if (!current) throw notFound('Cobro no encontrado');
  if (current.invoiceStatus === 'AUTORIZADA') throw conflict('Este cobro tiene factura autorizada: se anula con una nota de crédito.');
  await repo.deleteCharge(params.id);
  return { ok: true };
});
