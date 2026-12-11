/**
 * Reglas de la agenda sobre el repositorio: turnos libres, reserva desde la web y citas del panel.
 */
import type { Repository } from './db';
import { conflict, notFound } from './errors';
import { computeSlots } from '@/lib/slots';
import { clinicDateOf, dayRange } from '@/lib/schedule';
import { normalizeEcPhone } from '@/lib/phone';
import type { AgendaItem, AppointmentStatus, PatientInput } from '@/lib/medical/types';
import { logger } from '@/lib/logger';
import { googleBusy } from './google/calendar';

/** Máximo de citas futuras activas por cédula desde la web (frena reservas basura). */
const MAX_ACTIVE_PER_PATIENT = 2;

export async function availableSlots(repo: Repository, date: string, serviceId: string, forStaff = false): Promise<string[]> {
  const service = await repo.getService(serviceId);
  if (!service || (!forStaff && !service.isActive)) return [];
  // Para la web también cuentan los eventos propios del doctor en Google Calendar (si lo conectó)
  const range = dayRange(date);
  const [busy, google] = await Promise.all([repo.busyRanges(range), forStaff ? [] : googleBusy(repo, range)]);
  return computeSlots({ date, durationMinutes: service.durationMinutes, busy: [...busy, ...google], nowMs: Date.now(), forStaff });
}

export interface WebBookingInput {
  serviceId: string;
  startAt: string;
  firstName: string;
  lastName: string;
  cedula: string;
  phone: string;
  notes?: string;
}

/** Reserva rápida desde la web: reutiliza la paciente por cédula y deja la cita PENDIENTE. */
export async function createWebBooking(repo: Repository, input: WebBookingInput) {
  const cedula = input.cedula.replace(/[\s-]/g, '');
  const phone = normalizeEcPhone(input.phone) as string;
  const contactName = `${input.firstName} ${input.lastName}`.replace(/\s+/g, ' ').trim();

  const service = await repo.getService(input.serviceId);
  if (!service || !service.isActive) throw notFound('Ese servicio ya no está disponible. Elige otro, por favor.');

  const slots = await availableSlots(repo, clinicDateOf(input.startAt), service.id);
  if (!slots.some((slot) => Date.parse(slot) === Date.parse(input.startAt))) {
    throw conflict('Ese horario acaba de ocuparse. Elige otro, por favor.', { slotTaken: true });
  }

  // Sus datos guardados no se sobrescriben desde la web: el nombre y WhatsApp de esta reserva quedan en la cita.
  let patient = await repo.findPatientByCedula(cedula);
  if (patient) {
    const active = await repo.countActiveFutureAppointments(patient.id, new Date().toISOString());
    if (active >= MAX_ACTIVE_PER_PATIENT) {
      throw conflict('No pudimos registrar la cita con estos datos. Escríbenos por WhatsApp y te ayudamos.');
    }
  } else {
    try {
      patient = await repo.createPatient(emptyPatient({ cedula, firstName: input.firstName, lastName: input.lastName, phone }));
    } catch (error: any) {
      // Otra reserva con la misma cédula se registró a la vez
      patient = await repo.findPatientByCedula(cedula);
      if (!patient) throw error;
    }
  }

  const start = new Date(input.startAt);
  const appointment = await repo.createAppointment({
    patientId: patient.id,
    serviceId: service.id,
    startAt: start.toISOString(),
    endAt: new Date(start.getTime() + service.durationMinutes * 60000).toISOString(),
    status: 'PENDING',
    notes: input.notes?.trim() || null,
    contactName,
    contactPhone: phone,
    paymentMethod: 'EN_CONSULTORIO',
  });

  logger.info({ appointmentId: appointment.id }, 'Web booking created');
  return { appointment, service };
}

export function emptyPatient(base: { cedula: string; firstName: string; lastName: string; phone: string; idType?: 'CEDULA' | 'PASAPORTE' }): PatientInput {
  return {
    idType: base.idType ?? 'CEDULA',
    cedula: base.cedula,
    firstName: base.firstName,
    lastName: base.lastName,
    phone: base.phone,
    birthDate: null,
    email: null,
    address: null,
    bloodType: null,
    allergies: null,
    personalHistory: null,
    surgicalHistory: null,
    familyHistory: null,
    menarche: null,
    cycles: null,
    contraception: null,
    gestas: 0,
    partos: 0,
    abortos: 0,
    cesareas: 0,
    fum: null,
    fppUltrasound: null,
    pregnant: false,
    lastPap: null,
    notes: null,
  };
}

/** Cita creada por el doctor desde el panel. Avisa si se cruza con otra cita o un bloqueo. */
export async function createStaffAppointment(
  repo: Repository,
  input: { patientId: string; serviceId: string; startAt: string; notes: string | null; status: AppointmentStatus; force: boolean }
): Promise<AgendaItem> {
  const [service, patient] = await Promise.all([repo.getService(input.serviceId), repo.getPatient(input.patientId)]);
  if (!service) throw notFound('Ese servicio no existe.');
  if (!patient) throw notFound('Esa paciente no existe.');

  const start = Date.parse(input.startAt);
  const end = start + service.durationMinutes * 60000;
  if (!input.force) {
    const range = { from: new Date(start).toISOString(), to: new Date(end).toISOString() };
    const [busy, google] = await Promise.all([repo.busyRanges(range), googleBusy(repo, range)]);
    const clash = busy.find((r) => start < r.end && end > r.start);
    if (clash) {
      throw conflict(
        clash.kind === 'bloqueo' ? 'Ese horario está bloqueado.' : 'Ese horario se cruza con otra cita.',
        { overlap: clash.kind }
      );
    }
    if (google.some((r) => start < r.end && end > r.start)) {
      throw conflict('Ese horario está ocupado en tu Google Calendar.', { overlap: 'google' });
    }
  }

  return repo.createAppointment({
    patientId: patient.id,
    serviceId: service.id,
    startAt: new Date(start).toISOString(),
    endAt: new Date(end).toISOString(),
    status: input.status,
    notes: input.notes,
    contactName: null,
    contactPhone: null,
    paymentMethod: 'EN_CONSULTORIO',
  });
}
