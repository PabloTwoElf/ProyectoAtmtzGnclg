import { appointmentPatchSchema } from '@/lib/medical/schemas';
import { notFound } from '@/server/errors';
import { parseJson, staffRoute } from '@/server/http';
import { alCambiarCita } from '@/server/integraciones';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

/** Cambia el estado (pendiente, confirmada, atendida, cancelada) o la nota de una cita. */
export const PATCH = staffRoute<{ id: string }>(async ({ request, params, repo }) => {
  const patch = await parseJson(request, appointmentPatchSchema);
  const appointment = await repo.updateAppointment(params.id, patch);
  if (!appointment) throw notFound('Cita no encontrada');
  if (patch.status) await alCambiarCita(repo, appointment);
  return { appointment };
});
