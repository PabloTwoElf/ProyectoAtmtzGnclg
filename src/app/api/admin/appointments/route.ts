import { adminAppointmentSchema } from '@/lib/medical/schemas';
import { createStaffAppointment, emptyPatient } from '@/server/agenda';
import { json, parseJson, staffRoute } from '@/server/http';
import { alCambiarCita } from '@/server/integraciones';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

/** Nueva cita desde el panel. Puede registrar a la paciente en el mismo paso. */
export const POST = staffRoute(async ({ request, repo }) => {
  const input = await parseJson(request, adminAppointmentSchema);

  let patientId = input.patientId;
  if (!patientId && input.newPatient) {
    const existing = await repo.findPatientByCedula(input.newPatient.cedula);
    patientId = existing
      ? existing.id
      : (await repo.createPatient(emptyPatient(input.newPatient))).id;
  }

  const appointment = await createStaffAppointment(repo, {
    patientId: patientId!,
    serviceId: input.serviceId,
    startAt: input.startAt,
    notes: input.notes,
    status: input.status,
    force: input.force,
  });
  await alCambiarCita(repo, appointment);
  return json({ appointment }, 201);
});
