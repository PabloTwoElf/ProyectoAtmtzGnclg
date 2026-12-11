/**
 * Capa de datos del sistema médico.
 *
 * Las rutas de la API solo hablan con esta interfaz. Hay dos implementaciones:
 *  - SupabaseRepository (producción): PostgreSQL + Storage de Supabase.
 *  - LocalRepository (tu PC, sin Supabase): un archivo JSON en .data/ con datos de prueba.
 *
 * Las fechas de rango (`from`/`to`) de las citas son instantes ISO; `to` es exclusivo.
 * Las de los cobros son días YYYY-MM-DD; ambas inclusive.
 */
import type {
  AgendaItem,
  AppointmentStatus,
  Attachment,
  Block,
  Charge,
  ChargeInput,
  ChargePatch,
  Evolution,
  EvolutionInput,
  NewAppointment,
  NewAttachment,
  Patient,
  PatientInput,
  PatientListItem,
  Post,
  Prescription,
  PrescriptionInput,
  PrescriptionTemplate,
  Service,
  StaffMember,
  StaffRole,
  StaffUser,
  TemplateInput,
} from '@/lib/medical/types';
import type { TextSamples } from '@/lib/medical/autocompletar';
import type { PushSubscriptionRecord } from '@/lib/integraciones';

export interface InstantRange {
  from: string;
  to: string;
}

export interface StoredFile {
  bytes?: Uint8Array;
  contentType?: string;
  /** Si el archivo vive en un almacenamiento externo, URL firmada y de corta duración */
  redirectUrl?: string;
}

export interface NewPost {
  bytes: Uint8Array;
  contentType: string;
  extension: string;
  caption: string | null;
  linkUrl: string | null;
  network: string | null;
}

export interface NewStaff {
  email: string;
  name: string;
  role: StaffRole;
  passwordHash: string;
  mustChangePassword: boolean;
}

export type StaffChange = Partial<Pick<StaffUser, 'name' | 'role' | 'active' | 'passwordHash' | 'mustChangePassword'>>;

export interface Repository {
  readonly mode: 'supabase' | 'local';

  // Equipo
  findStaffByEmail(email: string): Promise<StaffUser | null>;
  getStaff(id: string): Promise<StaffUser | null>;
  listStaff(): Promise<StaffMember[]>;
  /** Correo repetido → conflict (409). */
  createStaff(input: NewStaff): Promise<StaffMember>;
  updateStaff(id: string, change: StaffChange): Promise<StaffMember | null>;
  touchStaffLogin(id: string): Promise<void>;

  // Ajustes del consultorio (clave → JSON): Google Calendar, etc.
  getSetting<T = unknown>(key: string): Promise<T | null>;
  saveSetting(key: string, value: unknown): Promise<void>;
  /** Lo guarda solo si aún no existe (sin carreras) y devuelve el valor que quedó guardado. */
  initSetting<T>(key: string, value: T): Promise<T>;
  deleteSetting(key: string): Promise<void>;

  // Dispositivos que reciben avisos (Web Push)
  listPushSubscriptions(staffId?: string): Promise<PushSubscriptionRecord[]>;
  /** Mismo endpoint → se actualiza (el navegador renovó las claves o cambió de usuario). */
  savePushSubscription(input: Omit<PushSubscriptionRecord, 'id' | 'createdAt'>): Promise<PushSubscriptionRecord>;
  deletePushSubscription(endpoint: string, staffId?: string): Promise<boolean>;

  // Servicios
  listServices(options?: { includeInactive?: boolean }): Promise<Service[]>;
  getService(id: string): Promise<Service | null>;

  // Agenda
  listAgenda(range: InstantRange): Promise<AgendaItem[]>;
  listPatientAppointments(patientId: string): Promise<AgendaItem[]>;
  getAppointment(id: string): Promise<AgendaItem | null>;
  /** Citas activas y bloqueos que se cruzan con el rango (milisegundos). */
  busyRanges(range: InstantRange, options?: { excludeAppointmentId?: string }): Promise<Array<{ start: number; end: number; kind: 'cita' | 'bloqueo' }>>;
  countActiveFutureAppointments(patientId: string, nowIso: string): Promise<number>;
  /** Lanza un error 409 si ya hay otra cita activa que empieza a la misma hora. */
  createAppointment(input: NewAppointment): Promise<AgendaItem>;
  updateAppointment(id: string, patch: { status?: AppointmentStatus; notes?: string | null }): Promise<AgendaItem | null>;
  listBlocks(range: InstantRange): Promise<Block[]>;
  createBlock(input: { startAt: string; endAt: string; reason: string | null }): Promise<Block>;
  deleteBlock(id: string): Promise<boolean>;

  // Pacientes
  listPatients(options: { q?: string; archived?: boolean; limit?: number }): Promise<PatientListItem[]>;
  countPatients(options?: { createdFrom?: string }): Promise<number>;
  listPregnant(): Promise<PatientListItem[]>;
  getPatient(id: string): Promise<Patient | null>;
  findPatientByCedula(cedula: string): Promise<Patient | null>;
  /** Lanza un error 409 si la cédula ya existe. */
  createPatient(input: PatientInput): Promise<Patient>;
  updatePatient(id: string, patch: { data?: PatientInput; archived?: boolean }): Promise<Patient | null>;
  patientHasRecords(id: string): Promise<boolean>;
  deletePatient(id: string): Promise<boolean>;

  // Evoluciones (historia clínica)
  listEvolutions(patientId: string): Promise<Evolution[]>;
  getEvolution(id: string): Promise<Evolution | null>;
  createEvolution(patientId: string, input: EvolutionInput, createdBy: string | null): Promise<Evolution>;
  updateEvolution(id: string, input: EvolutionInput): Promise<Evolution | null>;
  deleteEvolution(id: string): Promise<boolean>;

  // Archivos clínicos (ecografías, exámenes)
  listAttachments(patientId: string): Promise<Attachment[]>;
  getAttachment(id: string): Promise<Attachment | null>;
  createAttachment(meta: NewAttachment, bytes: Uint8Array): Promise<Attachment>;
  readAttachment(attachment: Attachment): Promise<StoredFile>;
  deleteAttachment(id: string): Promise<boolean>;

  // Recetas
  listPrescriptions(options: { patientId?: string; limit?: number }): Promise<Prescription[]>;
  countPrescriptions(range?: InstantRange): Promise<number>;
  getPrescription(id: string): Promise<Prescription | null>;
  createPrescription(input: PrescriptionInput, createdBy: string | null): Promise<Prescription>;
  deletePrescription(id: string): Promise<boolean>;
  listTemplates(): Promise<PrescriptionTemplate[]>;
  createTemplate(input: TemplateInput): Promise<PrescriptionTemplate>;
  deleteTemplate(id: string): Promise<boolean>;

  // Cobros
  listCharges(options: { from?: string; to?: string; patientId?: string }): Promise<Charge[]>;
  getCharge(id: string): Promise<Charge | null>;
  createCharge(input: ChargeInput): Promise<Charge>;
  updateCharge(id: string, patch: ChargePatch): Promise<Charge | null>;
  deleteCharge(id: string): Promise<boolean>;

  // Autocompletado: textos ya escritos (antecedentes, consultas y recetas), los más recientes primero
  listTextSamples(): Promise<TextSamples>;

  // Publicaciones de la web
  listPosts(limit: number): Promise<Post[]>;
  createPost(input: NewPost): Promise<Post>;
  deletePost(id: string): Promise<boolean>;
  /** Solo en modo local: las imágenes se sirven desde .data/ */
  readPostImage(fileName: string): Promise<StoredFile | null>;
}
