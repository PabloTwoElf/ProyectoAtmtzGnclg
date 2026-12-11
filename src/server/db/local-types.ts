import type { PushSubscriptionRecord } from '@/lib/integraciones';
import type {
  AppointmentStatus,
  Attachment,
  Block,
  ChargeInput,
  Evolution,
  InvoiceStatus,
  Patient,
  Post,
  PrescriptionInput,
  PrescriptionTemplate,
  Service,
  StaffUser,
} from '@/lib/medical/types';

/** Estructura del archivo .data/gyneac-demo.json (modo local). */

export interface AppointmentRow {
  id: string;
  patientId: string;
  serviceId: string;
  startAt: string;
  endAt: string;
  status: AppointmentStatus;
  notes: string | null;
  contactName: string | null;
  contactPhone: string | null;
  paymentMethod: string;
  createdAt: string;
  updatedAt: string;
}

export interface PrescriptionRow extends PrescriptionInput {
  id: string;
  folio: number;
  issuedAt: string;
  createdBy: string | null;
  createdAt: string;
}

export interface ChargeRow extends ChargeInput {
  id: string;
  folio: number;
  paidAt: string | null;
  invoiceStatus: InvoiceStatus;
  sriAccessKey: string | null;
  sriAuthorization: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface LocalDb {
  version: 1;
  seededOn: string;
  staff: StaffUser[];
  services: Service[];
  patients: Patient[];
  appointments: AppointmentRow[];
  blocks: Block[];
  evolutions: Evolution[];
  attachments: Attachment[];
  prescriptions: PrescriptionRow[];
  templates: PrescriptionTemplate[];
  charges: ChargeRow[];
  posts: Post[];
  counters: { prescription: number; charge: number };
  /** Ajustes del consultorio (Google Calendar…) */
  settings: Record<string, unknown>;
  pushSubscriptions: PushSubscriptionRecord[];
}
