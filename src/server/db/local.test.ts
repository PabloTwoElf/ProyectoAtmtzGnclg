/**
 * Prueba de integración de la capa de datos en modo local (carpeta temporal, datos de prueba).
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import type { Repository } from './repository';

const dir = mkdtempSync(path.join(tmpdir(), 'gyneac-test-'));
process.env.LOCAL_DATA_DIR = dir;
let repo: Repository;
let agenda: typeof import('../agenda');

beforeAll(async () => {
  const { LocalRepository } = await import('./local');
  agenda = await import('../agenda');
  repo = new LocalRepository();
});
afterAll(() => rmSync(dir, { recursive: true, force: true }));

describe('repositorio local', () => {
  it('crea datos de prueba realistas la primera vez', async () => {
    const patients = await repo.listPatients({});
    expect(patients.length).toBe(18);
    expect(await repo.listServices()).toHaveLength(5);
    expect((await repo.listPregnant()).length).toBe(8);
    expect((await repo.listTemplates()).length).toBe(3);
    expect(await repo.findStaffByEmail('DOCTOR@demo.local')).toMatchObject({ role: 'doctor', active: true });
  });

  it('busca pacientes sin importar tildes ni mayúsculas', async () => {
    const found = await repo.listPatients({ q: 'perez nunez' });
    expect(found).toHaveLength(1);
    expect(found[0].lastName).toBe('Pérez Núñez');
  });

  it('no permite dos pacientes con la misma cédula', async () => {
    const [first] = await repo.listPatients({});
    const full = (await repo.getPatient(first.id))!;
    await expect(repo.createPatient({ ...full, firstName: 'Otra' })).rejects.toMatchObject({ status: 409 });
  });

  it('reserva desde la web y evita la doble reserva', async () => {
    const [service] = await repo.listServices();
    // Próximo lunes con turnos libres
    const { addDays, todayInClinic, weekdayOf } = await import('@/lib/schedule');
    let date = addDays(todayInClinic(), 1);
    while (weekdayOf(date) !== 1) date = addDays(date, 1);
    date = addDays(date, 21); // lejos de las citas de prueba
    const slots = await agenda.availableSlots(repo, date, service.id);
    expect(slots.length).toBeGreaterThan(0);

    const booking = await agenda.createWebBooking(repo, {
      serviceId: service.id,
      startAt: slots[0],
      firstName: 'Lucía',
      lastName: 'Prueba Test',
      cedula: '1710034065',
      phone: '0991234567',
      notes: 'Primera consulta',
    });
    expect(booking.appointment.status).toBe('PENDING');
    expect(booking.appointment.patientPhone).toBe('+593991234567');

    await expect(
      agenda.createWebBooking(repo, { serviceId: service.id, startAt: slots[0], firstName: 'Otra', lastName: 'Persona', cedula: '0926687856', phone: '0987654321' })
    ).rejects.toMatchObject({ status: 409 });

    const after = await agenda.availableSlots(repo, date, service.id);
    expect(after).not.toContain(slots[0]);
  });

  it('el doctor agenda con aviso de cruce y puede forzarlo', async () => {
    const [service] = await repo.listServices();
    const [patient] = await repo.listPatients({});
    const startAt = '2031-03-03T16:00:00-05:00';
    await agenda.createStaffAppointment(repo, { patientId: patient.id, serviceId: service.id, startAt, notes: null, status: 'CONFIRMED', force: false });
    await expect(
      agenda.createStaffAppointment(repo, { patientId: patient.id, serviceId: service.id, startAt: '2031-03-03T16:15:00-05:00', notes: null, status: 'CONFIRMED', force: false })
    ).rejects.toMatchObject({ status: 409 });
    const forced = await agenda.createStaffAppointment(repo, {
      patientId: patient.id, serviceId: service.id, startAt: '2031-03-03T16:15:00-05:00', notes: null, status: 'CONFIRMED', force: true,
    });
    expect(forced.status).toBe('CONFIRMED');
  });

  it('historia clínica: evolución, receta con folio y cobro', async () => {
    const [patient] = await repo.listPatients({});
    const evolution = await repo.createEvolution(
      patient.id,
      {
        visitAt: new Date().toISOString(),
        appointmentId: null,
        reason: 'Control',
        vitals: { systolic: 110, diastolic: 70 },
        physicalExam: null,
        diagnoses: [{ code: 'Z01.4', description: 'Examen ginecológico' }],
        plan: null,
      },
      'test'
    );
    expect((await repo.listEvolutions(patient.id))[0].id).toBe(evolution.id);

    const before = await repo.listPrescriptions({ limit: 1 });
    const prescription = await repo.createPrescription(
      { patientId: patient.id, evolutionId: evolution.id, diagnosis: null, items: [{ medication: 'Paracetamol 500 mg', quantity: '10', dose: '1', frequency: 'c/8h', duration: '3 días' }], instructions: null, nextVisit: null },
      'test'
    );
    expect(prescription.folio).toBe((before[0]?.folio ?? 0) + 1);
    expect(prescription.patientCedula).toBe(patient.cedula);

    const charge = await repo.createCharge({
      patientId: patient.id, appointmentId: null, concept: 'Consulta', amount: 50, method: 'EFECTIVO', status: 'PENDIENTE',
      chargedOn: '2031-01-01', notes: null, billing: null,
    });
    expect(charge.paidAt).toBeNull();
    const paid = await repo.updateCharge(charge.id, { status: 'PAGADO' });
    expect(paid?.paidAt).toBeTruthy();
    expect(await repo.patientHasRecords(patient.id)).toBe(true);

    await repo.deleteEvolution(evolution.id);
    expect((await repo.getPrescription(prescription.id))?.evolutionId).toBeNull();
  });

  it('archivos clínicos se guardan y se leen', async () => {
    const [patient] = await repo.listPatients({});
    const bytes = new TextEncoder().encode('%PDF-1.4 prueba');
    const attachment = await repo.createAttachment(
      { patientId: patient.id, evolutionId: null, kind: 'EXAMEN', fileName: 'biometría hemática.pdf', mimeType: 'application/pdf', description: null },
      bytes
    );
    const file = await repo.readAttachment(attachment);
    expect(new TextDecoder().decode(file.bytes)).toBe('%PDF-1.4 prueba');
    expect(await repo.deleteAttachment(attachment.id)).toBe(true);
  });
});
