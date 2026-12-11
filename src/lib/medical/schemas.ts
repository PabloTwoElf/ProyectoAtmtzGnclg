/**
 * Validación (Zod) de todo lo que entra al sistema médico desde el panel.
 * Se usa en el servidor; el navegador valida lo básico para dar avisos rápidos.
 */
import { z } from 'zod';
import { validateEcuadorianId } from '../validation';
import { normalizeEcPhone } from '../phone';
import { BLOOD_TYPES } from './catalogs';
import { isIsoDate } from './obstetrics';
import { todayInClinic } from '../schedule';

const emptyToNull = (value: unknown) =>
  value === '' || value === undefined || (typeof value === 'string' && value.trim() === '') ? null : value;

/** Texto opcional: "" → null */
const optText = (max: number) =>
  z.preprocess(emptyToNull, z.string().trim().max(max, `Máximo ${max} caracteres`).nullable()).default(null);

const reqText = (max: number, message: string) => z.string().trim().min(1, message).max(max, `Máximo ${max} caracteres`);

/**
 * Documento de la paciente. La cédula solo exige 10 dígitos: si el dígito verificador no cuadra, el panel
 * avisa (cedulaDudosa) pero deja guardar, porque hay cédulas reales que el algoritmo no reconoce y el doctor
 * no puede quedarse sin registrar a una paciente por eso.
 */
export function documentProblem(idType: 'CEDULA' | 'PASAPORTE', value: string): string | null {
  if (idType === 'CEDULA') {
    if (!value) return 'Escribe la cédula';
    return /^\d{10}$/.test(value) ? null : `La cédula debe tener 10 dígitos (tiene ${value.replace(/\D/g, '').length})`;
  }
  return /^[A-Z0-9]{5,20}$/.test(value) ? null : 'Pasaporte inválido (5 a 20 letras o números)';
}

/** Cédula de 10 dígitos cuyo dígito verificador no cuadra: probablemente mal escrita. */
export function cedulaDudosa(idType: string, value: string): boolean {
  const clean = value.replace(/[\s-]/g, '');
  return idType === 'CEDULA' && /^\d{10}$/.test(clean) && !validateEcuadorianId(clean);
}

const dateString = z.string().refine(isIsoDate, 'Fecha inválida');
/** Fecha opcional YYYY-MM-DD: "" → null */
const optDate = z.preprocess(emptyToNull, dateString.nullable()).default(null);

/** Número opcional: "" → null */
const optNumber = (min: number, max: number) =>
  z.preprocess(
    (value) => (emptyToNull(value) === null ? null : Number(value)),
    z.number({ invalid_type_error: 'Número inválido' }).min(min, `Mínimo ${min}`).max(max, `Máximo ${max}`).nullable()
  ).default(null);

const count = z.preprocess(
  (value) => (emptyToNull(value) === null ? 0 : Number(value)),
  z.number().int('Número entero').min(0).max(30)
);

/** Celular de Ecuador (se normaliza a +5939…) u otro teléfono con 7 a 15 dígitos. */
const phoneSchema = z
  .string()
  .trim()
  .min(1, 'Escribe un teléfono')
  .transform((value) => normalizeEcPhone(value) ?? value.replace(/[^\d+]/g, ''))
  .refine((value) => /^\+?\d{7,15}$/.test(value), 'Teléfono inválido');

const notFuture = (value: string | null) => !value || value <= todayInClinic();

// ---------------------------------------------------------------------------
// Pacientes
// ---------------------------------------------------------------------------

export const patientInputSchema = z
  .object({
    idType: z.enum(['CEDULA', 'PASAPORTE']).default('CEDULA'),
    cedula: z.string().trim().transform((value) => value.replace(/[\s-]/g, '').toUpperCase()),
    firstName: z.string().trim().min(2, 'Escribe los nombres').max(100),
    lastName: z.string().trim().min(2, 'Escribe los apellidos').max(100),
    birthDate: optDate.refine(notFuture, 'La fecha de nacimiento no puede ser futura'),
    phone: phoneSchema,
    email: z.preprocess(emptyToNull, z.string().trim().email('Correo inválido').max(255).nullable()).default(null),
    address: optText(300),
    bloodType: z.preprocess(emptyToNull, z.enum(BLOOD_TYPES as [string, ...string[]]).nullable()).default(null),
    allergies: optText(500),
    personalHistory: optText(4000),
    surgicalHistory: optText(4000),
    familyHistory: optText(4000),
    menarche: optNumber(6, 25),
    cycles: optText(100),
    contraception: optText(200),
    gestas: count,
    partos: count,
    abortos: count,
    cesareas: count,
    fum: optDate.refine(notFuture, 'La FUM no puede ser futura'),
    fppUltrasound: optDate,
    pregnant: z.boolean().default(false),
    lastPap: optDate.refine(notFuture, 'La fecha del último PAP no puede ser futura'),
    notes: optText(4000),
  })
  .superRefine((value, ctx) => {
    const problem = documentProblem(value.idType, value.cedula);
    if (problem) ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['cedula'], message: problem });
    if (value.pregnant && !value.fum && !value.fppUltrasound) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['fum'],
        message: 'Para calcular la FPP registra la FUM o la FPP por ecografía',
      });
    }
  });

/** Para editar: mismos campos, todos opcionales, más archivar/restaurar. */
export const patientPatchSchema = z.object({
  data: patientInputSchema.optional(),
  archived: z.boolean().optional(),
});

/** Paciente rápida desde la agenda (nombre, cédula y WhatsApp). */
export const quickPatientSchema = z
  .object({
    idType: z.enum(['CEDULA', 'PASAPORTE']).default('CEDULA'),
    cedula: z.string().trim().transform((value) => value.replace(/[\s-]/g, '').toUpperCase()),
    firstName: z.string().trim().min(2, 'Escribe los nombres').max(100),
    lastName: z.string().trim().min(2, 'Escribe los apellidos').max(100),
    phone: phoneSchema,
  })
  .superRefine((value, ctx) => {
    const problem = documentProblem(value.idType, value.cedula);
    if (problem) ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['cedula'], message: problem });
  });

// ---------------------------------------------------------------------------
// Agenda (panel)
// ---------------------------------------------------------------------------

export const agendaQuerySchema = z.object({
  from: dateString,
  days: z.coerce.number().int().min(1).max(42).default(7),
});

export const adminAppointmentSchema = z
  .object({
    patientId: z.string().uuid().optional(),
    newPatient: quickPatientSchema.optional(),
    serviceId: z.string().uuid('Elige el motivo'),
    startAt: z.string().datetime({ offset: true, message: 'Fecha y hora inválidas' }),
    notes: optText(1000),
    status: z.enum(['PENDING', 'CONFIRMED']).default('CONFIRMED'),
    /** Agendar aunque se cruce con otra cita o un bloqueo */
    force: z.boolean().default(false),
  })
  .refine((value) => Boolean(value.patientId) !== Boolean(value.newPatient), {
    message: 'Elige una paciente o registra una nueva',
    path: ['patientId'],
  });

export const appointmentPatchSchema = z.object({
  status: z.enum(['PENDING', 'CONFIRMED', 'COMPLETED', 'CANCELLED']).optional(),
  notes: optText(1000).optional(),
});

// ---------------------------------------------------------------------------
// Evoluciones
// ---------------------------------------------------------------------------

const vitalsSchema = z
  .object({
    systolic: optNumber(40, 260),
    diastolic: optNumber(20, 180),
    heartRate: optNumber(20, 250),
    respRate: optNumber(4, 80),
    temperature: optNumber(30, 45),
    weight: optNumber(20, 300),
    height: optNumber(80, 230),
    spo2: optNumber(50, 100),
    fetalHeartRate: optNumber(50, 250),
    fundalHeight: optNumber(5, 50),
  })
  .default({});

export const diagnosisSchema = z.object({
  code: z
    .string()
    .trim()
    .max(10)
    .transform((value) => value.toUpperCase())
    .refine((value) => value === '' || /^[A-Z]\d{2}(\.\d{1,2})?$/.test(value), 'Código CIE-10 inválido (ej.: Z34.0)'),
  description: z.string().trim().min(2, 'Describe el diagnóstico').max(300),
});

export const evolutionInputSchema = z.object({
  visitAt: z.string().datetime({ offset: true, message: 'Fecha inválida' }),
  appointmentId: z.preprocess(emptyToNull, z.string().uuid().nullable()).default(null),
  reason: reqText(1000, 'Escribe el motivo de consulta'),
  vitals: vitalsSchema,
  physicalExam: optText(8000),
  diagnoses: z.array(diagnosisSchema).max(10).default([]),
  plan: optText(8000),
});

// ---------------------------------------------------------------------------
// Recetas
// ---------------------------------------------------------------------------

export const prescriptionItemSchema = z.object({
  medication: reqText(200, 'Escribe el medicamento'),
  quantity: z.string().trim().max(60).default(''),
  dose: z.string().trim().max(120).default(''),
  frequency: z.string().trim().max(120).default(''),
  duration: z.string().trim().max(120).default(''),
});

export const prescriptionInputSchema = z.object({
  patientId: z.string().uuid('Elige la paciente'),
  evolutionId: z.preprocess(emptyToNull, z.string().uuid().nullable()).default(null),
  diagnosis: optText(300),
  items: z.array(prescriptionItemSchema).min(1, 'Agrega al menos un medicamento').max(20),
  instructions: optText(3000),
  nextVisit: optDate,
});

export const templateInputSchema = z.object({
  name: reqText(80, 'Ponle un nombre a la plantilla'),
  diagnosis: optText(300),
  items: z.array(prescriptionItemSchema).min(1, 'Agrega al menos un medicamento').max(20),
  instructions: optText(3000),
});

// ---------------------------------------------------------------------------
// Cobros
// ---------------------------------------------------------------------------

export function validateRuc(ruc: string): boolean {
  // 13 dígitos; persona natural = cédula válida + "001". Sociedades y públicas: 13 dígitos terminados en 001.
  if (!/^\d{13}$/.test(ruc) || !ruc.endsWith('001')) return false;
  const third = Number(ruc[2]);
  if (third < 6) return validateEcuadorianId(ruc.slice(0, 10));
  return third === 6 || third === 9;
}

export const billingSchema = z
  .object({
    idType: z.enum(['CEDULA', 'RUC', 'PASAPORTE', 'CONSUMIDOR_FINAL']),
    idNumber: z.string().trim().max(20).default(''),
    name: z.string().trim().max(300).default(''),
    address: optText(300),
    email: z.preprocess(emptyToNull, z.string().trim().email('Correo inválido').max(255).nullable()).default(null),
    phone: optText(20),
  })
  .transform((value) =>
    value.idType === 'CONSUMIDOR_FINAL'
      ? { ...value, idNumber: '9999999999999', name: value.name || 'CONSUMIDOR FINAL' }
      : value
  )
  .superRefine((value, ctx) => {
    if (value.idType === 'CEDULA' && !validateEcuadorianId(value.idNumber)) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['idNumber'], message: 'Cédula inválida' });
    }
    if (value.idType === 'RUC' && !validateRuc(value.idNumber)) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['idNumber'], message: 'RUC inválido (13 dígitos, termina en 001)' });
    }
    if (value.idType === 'PASAPORTE' && !/^[A-Za-z0-9]{5,20}$/.test(value.idNumber)) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['idNumber'], message: 'Pasaporte inválido' });
    }
    if (value.idType !== 'CONSUMIDOR_FINAL' && value.name.length < 3) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['name'], message: 'Escribe el nombre o razón social' });
    }
  });

const amountSchema = z.preprocess(
  (value) => (typeof value === 'string' ? Number(value.replace(',', '.')) : value),
  z
    .number({ invalid_type_error: 'Monto inválido' })
    .positive('El monto debe ser mayor a 0')
    .max(100000, 'Monto demasiado alto')
    .transform((value) => Math.round(value * 100) / 100)
);

export const chargeInputSchema = z.object({
  patientId: z.preprocess(emptyToNull, z.string().uuid().nullable()).default(null),
  appointmentId: z.preprocess(emptyToNull, z.string().uuid().nullable()).default(null),
  concept: reqText(200, 'Escribe el concepto'),
  amount: amountSchema,
  method: z.enum(['EFECTIVO', 'TRANSFERENCIA', 'TARJETA']),
  status: z.enum(['PAGADO', 'PENDIENTE']),
  chargedOn: dateString,
  notes: optText(1000),
  billing: billingSchema.nullable().default(null),
});

/** Editar un cobro: solo los campos enviados (sin valores por defecto que pisen lo guardado). */
export const chargePatchSchema = z.object({
  concept: reqText(200, 'Escribe el concepto').optional(),
  amount: amountSchema.optional(),
  method: z.enum(['EFECTIVO', 'TRANSFERENCIA', 'TARJETA']).optional(),
  status: z.enum(['PAGADO', 'PENDIENTE']).optional(),
  chargedOn: dateString.optional(),
  notes: z.preprocess(emptyToNull, z.string().trim().max(1000).nullable()).optional(),
  billing: billingSchema.nullable().optional(),
});

export const chargeQuerySchema = z.object({
  from: dateString,
  to: dateString,
  patientId: z.string().uuid().optional(),
});

// ---------------------------------------------------------------------------
// Acceso
// ---------------------------------------------------------------------------

export const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email('Escribe tu correo').max(255),
  password: z.string().min(1, 'Escribe tu contraseña').max(200),
});
