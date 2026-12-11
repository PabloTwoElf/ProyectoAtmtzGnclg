/**
 * Tipos del sistema médico (compartidos entre servidor y navegador).
 * En la base de datos las columnas van en snake_case; aquí todo va en camelCase.
 */

// ---------------------------------------------------------------------------
// Agenda
// ---------------------------------------------------------------------------

export type AppointmentStatus =
  | 'PENDING'
  | 'CONFIRMED'
  | 'COMPLETED'
  | 'CANCELLED'
  | 'AWAITING_TRANSFER'
  | 'EXPIRED';

/** Estados que ocupan el horario. */
export const ACTIVE_STATUSES: AppointmentStatus[] = ['PENDING', 'CONFIRMED', 'AWAITING_TRANSFER'];

export const STATUS_LABEL: Record<AppointmentStatus, string> = {
  PENDING: 'Pendiente',
  CONFIRMED: 'Confirmada',
  COMPLETED: 'Atendida',
  CANCELLED: 'Cancelada',
  AWAITING_TRANSFER: 'Transferencia por aprobar',
  EXPIRED: 'Expirada',
};

export interface Service {
  id: string;
  name: string;
  description: string | null;
  durationMinutes: number;
  priceUsd: number;
  isActive: boolean;
}

export interface AgendaItem {
  id: string;
  patientId: string;
  serviceId: string;
  serviceName: string | null;
  startAt: string;
  endAt: string;
  /** Fecha (YYYY-MM-DD) de la cita en hora de Ambato */
  clinicDate: string;
  status: AppointmentStatus;
  notes: string | null;
  patientName: string;
  patientPhone: string | null;
  patientCedula: string | null;
  paymentMethod: string | null;
}

export interface NewAppointment {
  patientId: string;
  serviceId: string;
  startAt: string;
  endAt: string;
  status: AppointmentStatus;
  notes: string | null;
  contactName: string | null;
  contactPhone: string | null;
  paymentMethod: 'EN_CONSULTORIO';
}

export interface Block {
  id: string;
  startAt: string;
  endAt: string;
  reason: string | null;
}

// ---------------------------------------------------------------------------
// Equipo del consultorio (usuarios del panel)
// ---------------------------------------------------------------------------

export type { StaffRole } from '@/lib/auth/roles';
import type { StaffRole } from '@/lib/auth/roles';

export interface StaffUser {
  id: string;
  email: string;
  name: string;
  role: StaffRole;
  passwordHash: string;
  active: boolean;
  /** Entró con una contraseña temporal: el panel le pide crear la suya. */
  mustChangePassword: boolean;
  lastLoginAt?: string | null;
  createdAt?: string | null;
}

/** Lo que se muestra del equipo (nunca el hash de la contraseña). */
export type StaffMember = Omit<StaffUser, 'passwordHash'>;

// ---------------------------------------------------------------------------
// Pacientes e historia clínica
// ---------------------------------------------------------------------------

export type PatientIdType = 'CEDULA' | 'PASAPORTE';

export interface PatientInput {
  idType: PatientIdType;
  /** Cédula (10 dígitos) o pasaporte */
  cedula: string;
  firstName: string;
  lastName: string;
  birthDate: string | null;
  phone: string;
  email: string | null;
  address: string | null;
  bloodType: string | null;
  allergies: string | null;
  personalHistory: string | null;
  surgicalHistory: string | null;
  familyHistory: string | null;
  /** Edad de la menarquia (años) */
  menarche: number | null;
  /** Ciclos menstruales, p. ej. "28/5 regulares" */
  cycles: string | null;
  contraception: string | null;
  gestas: number;
  partos: number;
  abortos: number;
  cesareas: number;
  /** Fecha de última menstruación (YYYY-MM-DD) */
  fum: string | null;
  /** FPP corregida por ecografía (YYYY-MM-DD), si el doctor la registra */
  fppUltrasound: string | null;
  pregnant: boolean;
  /** Fecha del último Papanicolaou (YYYY-MM-DD) */
  lastPap: string | null;
  notes: string | null;
}

export interface Patient extends PatientInput {
  id: string;
  archivedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface PatientListItem {
  id: string;
  idType: PatientIdType;
  cedula: string;
  firstName: string;
  lastName: string;
  phone: string;
  birthDate: string | null;
  pregnant: boolean;
  fum: string | null;
  fppUltrasound: string | null;
  allergies: string | null;
  archivedAt: string | null;
  createdAt: string;
  /** Fecha de la última evolución registrada */
  lastVisit: string | null;
}

export interface Vitals {
  systolic?: number | null;
  diastolic?: number | null;
  heartRate?: number | null;
  respRate?: number | null;
  temperature?: number | null;
  weight?: number | null;
  height?: number | null;
  spo2?: number | null;
  /** Frecuencia cardiaca fetal (lpm) */
  fetalHeartRate?: number | null;
  /** Altura uterina (cm) */
  fundalHeight?: number | null;
}

export interface Diagnosis {
  /** Código CIE-10, p. ej. "Z34.0" (puede ir vacío) */
  code: string;
  description: string;
}

export interface EvolutionInput {
  /** Fecha y hora de la consulta (ISO) */
  visitAt: string;
  appointmentId: string | null;
  reason: string;
  vitals: Vitals;
  physicalExam: string | null;
  diagnoses: Diagnosis[];
  plan: string | null;
}

export interface Evolution extends EvolutionInput {
  id: string;
  patientId: string;
  createdBy: string | null;
  createdAt: string;
  updatedAt: string;
}

export type AttachmentKind = 'ECOGRAFIA' | 'EXAMEN' | 'OTRO';

export const ATTACHMENT_KIND_LABEL: Record<AttachmentKind, string> = {
  ECOGRAFIA: 'Ecografía',
  EXAMEN: 'Examen',
  OTRO: 'Otro',
};

export interface Attachment {
  id: string;
  patientId: string;
  evolutionId: string | null;
  kind: AttachmentKind;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  storagePath: string;
  description: string | null;
  createdAt: string;
}

export interface NewAttachment {
  patientId: string;
  evolutionId: string | null;
  kind: AttachmentKind;
  fileName: string;
  mimeType: string;
  description: string | null;
}

// ---------------------------------------------------------------------------
// Recetas
// ---------------------------------------------------------------------------

export interface PrescriptionItem {
  /** Nombre genérico, concentración y forma, p. ej. "Ácido fólico 1 mg tabletas" */
  medication: string;
  /** Cantidad a dispensar, p. ej. "30 (treinta)" */
  quantity: string;
  dose: string;
  frequency: string;
  duration: string;
}

export interface PrescriptionInput {
  patientId: string;
  evolutionId: string | null;
  diagnosis: string | null;
  items: PrescriptionItem[];
  instructions: string | null;
  /** Próximo control (YYYY-MM-DD) */
  nextVisit: string | null;
}

export interface Prescription extends PrescriptionInput {
  id: string;
  folio: number;
  issuedAt: string;
  patientName: string;
  patientCedula: string;
  patientBirthDate: string | null;
  patientPhone: string | null;
  createdAt: string;
}

export interface PrescriptionTemplate {
  id: string;
  name: string;
  diagnosis: string | null;
  items: PrescriptionItem[];
  instructions: string | null;
  createdAt: string;
}

export type TemplateInput = Omit<PrescriptionTemplate, 'id' | 'createdAt'>;

// ---------------------------------------------------------------------------
// Cobros y facturación
// ---------------------------------------------------------------------------

export type PaymentMethod = 'EFECTIVO' | 'TRANSFERENCIA' | 'TARJETA';
export type ChargeStatus = 'PAGADO' | 'PENDIENTE';
export type InvoiceStatus = 'SIN_FACTURA' | 'AUTORIZADA' | 'RECHAZADA';
export type BuyerIdType = 'CEDULA' | 'RUC' | 'PASAPORTE' | 'CONSUMIDOR_FINAL';

export const PAYMENT_METHOD_LABEL: Record<PaymentMethod, string> = {
  EFECTIVO: 'Efectivo',
  TRANSFERENCIA: 'Transferencia',
  TARJETA: 'Tarjeta',
};

export const BUYER_ID_LABEL: Record<BuyerIdType, string> = {
  CEDULA: 'Cédula',
  RUC: 'RUC',
  PASAPORTE: 'Pasaporte',
  CONSUMIDOR_FINAL: 'Consumidor final',
};

export interface BillingData {
  idType: BuyerIdType;
  idNumber: string;
  /** Nombre o razón social */
  name: string;
  address: string | null;
  email: string | null;
  phone: string | null;
}

export interface ChargeInput {
  patientId: string | null;
  appointmentId: string | null;
  concept: string;
  amount: number;
  method: PaymentMethod;
  status: ChargeStatus;
  /** Fecha del cobro (YYYY-MM-DD, hora de Ambato) */
  chargedOn: string;
  notes: string | null;
  billing: BillingData | null;
}

export interface Charge extends ChargeInput {
  id: string;
  folio: number;
  patientName: string | null;
  paidAt: string | null;
  invoiceStatus: InvoiceStatus;
  sriAccessKey: string | null;
  sriAuthorization: string | null;
  createdAt: string;
}

export type ChargePatch = Partial<ChargeInput> & {
  invoiceStatus?: InvoiceStatus;
  sriAccessKey?: string | null;
  sriAuthorization?: string | null;
};

// ---------------------------------------------------------------------------
// Publicaciones de la web
// ---------------------------------------------------------------------------

export interface Post {
  id: string;
  imageUrl: string;
  imagePath: string;
  caption: string | null;
  linkUrl: string | null;
  network: string | null;
  createdAt: string;
}

// ---------------------------------------------------------------------------
// Panel principal
// ---------------------------------------------------------------------------

export interface DashboardData {
  today: string;
  mode: 'supabase' | 'local';
  kpis: {
    appointmentsToday: number;
    pendingToday: number;
    patients: number;
    newPatientsMonth: number;
    incomeMonth: number;
    pendingMonth: number;
    prescriptionsMonth: number;
  };
  week: Array<{ date: string; appointments: number; income: number }>;
  todayAppointments: AgendaItem[];
  upcomingBirths: Array<{ patientId: string; name: string; fpp: string; weeks: number; days: number }>;
}
