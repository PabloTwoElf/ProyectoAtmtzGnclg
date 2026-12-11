import { evolutionInputSchema } from '@/lib/medical/schemas';
import { notFound } from '@/server/errors';
import { json, parseJson, staffRoute } from '@/server/http';
import { alCambiarCita } from '@/server/integraciones';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

/** Nueva evolución (consulta) en la historia clínica. Si viene de una cita, la marca como atendida. */
export const POST = staffRoute<{ id: string }>(async ({ request, params, repo, session }) => {
  const input = await parseJson(request, evolutionInputSchema);
  if (!(await repo.getPatient(params.id))) throw notFound('Paciente no encontrada');
  const evolution = await repo.createEvolution(params.id, input, session.email);
  if (input.appointmentId) {
    const appointment = await repo.getAppointment(input.appointmentId);
    if (appointment?.patientId === params.id && appointment.status !== 'CANCELLED') {
      const updated = await repo.updateAppointment(appointment.id, { status: 'COMPLETED' });
      if (updated) await alCambiarCita(repo, updated);
    }
  }
  return json({ evolution }, 201);
});
