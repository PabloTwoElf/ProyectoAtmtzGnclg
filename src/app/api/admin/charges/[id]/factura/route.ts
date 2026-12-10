import { badRequest, notFound } from '@/server/errors';
import { json, staffRoute } from '@/server/http';
import { claveAccesoPreview, facturaFromCharge, getSriProvider } from '@/server/sri';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

/**
 * Emitir la factura electrónica de un cobro a través del proveedor SRI configurado.
 * Sin proveedor responde 501 y la pre-factura sigue disponible en PDF.
 */
export const POST = staffRoute<{ id: string }>(async ({ params, repo }) => {
  const charge = await repo.getCharge(params.id);
  if (!charge) throw notFound('Cobro no encontrado');
  if (!charge.billing) throw badRequest('Primero completa los datos de facturación.');
  if (charge.status !== 'PAGADO') throw badRequest('Solo se facturan cobros pagados.');

  const input = facturaFromCharge(charge, charge.billing);
  const provider = getSriProvider();
  const result = await provider.emitirFactura(input);

  if (result.estado === 'NO_CONFIGURADO') {
    return json({ ...result, proveedor: provider.nombre, claveAccesoMuestra: claveAccesoPreview(input) }, 501);
  }
  const updated = await repo.updateCharge(charge.id, {
    invoiceStatus: result.estado === 'AUTORIZADA' ? 'AUTORIZADA' : 'RECHAZADA',
    sriAccessKey: result.claveAcceso ?? null,
    sriAuthorization: result.numeroAutorizacion ?? null,
  });
  return json({ ...result, charge: updated }, result.estado === 'AUTORIZADA' ? 200 : 422);
});
