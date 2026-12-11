import { puede } from '@/lib/auth/roles';
import { patientPatchSchema } from '@/lib/medical/schemas';
import { conflict, notFound } from '@/server/errors';
import { parseJson, staffRoute } from '@/server/http';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

/** Historia clínica completa de una paciente (la asistente recibe la ficha sin consultas, archivos ni recetas). */
export const GET = staffRoute<{ id: string }>(async ({ params, repo, staff }) => {
  const patient = await repo.getPatient(params.id);
  if (!patient) throw notFound('Paciente no encontrada');
  const clinica = puede(staff.role, 'clinica');
  const [evolutions, attachments, prescriptions, charges, appointments] = await Promise.all([
    clinica ? repo.listEvolutions(patient.id) : [],
    clinica ? repo.listAttachments(patient.id) : [],
    clinica ? repo.listPrescriptions({ patientId: patient.id, limit: 100 }) : [],
    repo.listCharges({ patientId: patient.id }),
    repo.listPatientAppointments(patient.id),
  ]);
  return { patient, evolutions, attachments, prescriptions, charges, appointments };
});

/** Editar datos ({ data }) o archivar/restaurar ({ archived }). */
export const PATCH = staffRoute<{ id: string }>(async ({ request, params, repo }) => {
  const patch = await parseJson(request, patientPatchSchema);
  const patient = await repo.updatePatient(params.id, patch);
  if (!patient) throw notFound('Paciente no encontrada');
  return { patient };
});

/** Solo se borra una ficha sin registros (creada por error). Con historia clínica se archiva. */
export const DELETE = staffRoute<{ id: string }>(async ({ params, repo }) => {
  if (await repo.patientHasRecords(params.id)) {
    throw conflict('Esta paciente tiene historia clínica, citas o cobros: archívala en lugar de borrarla.');
  }
  if (!(await repo.deletePatient(params.id))) throw notFound('Paciente no encontrada');
  return { ok: true };
});
