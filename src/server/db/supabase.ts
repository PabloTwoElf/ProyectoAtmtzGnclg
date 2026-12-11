/**
 * Producción: PostgreSQL + Storage de Supabase, con la clave service_role/secret (solo en el servidor).
 * Las tablas se crean con supabase/schema.sql (npm run configurar).
 */
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { randomUUID } from 'node:crypto';
import { HttpError, conflict } from '../errors';
import { clinicDateOf } from '@/lib/schedule';
import { ACTIVE_STATUSES } from '@/lib/medical/types';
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
  StaffUser,
  TemplateInput,
} from '@/lib/medical/types';
import type { TextSamples } from '@/lib/medical/autocompletar';
import type { PushSubscriptionRecord } from '@/lib/integraciones';
import type { InstantRange, NewPost, NewStaff, Repository, StaffChange, StoredFile } from './repository';

const CLINICAL_BUCKET = 'clinical-files';
const POSTS_BUCKET = 'posts';

let client: SupabaseClient | null = null;
function sb(): SupabaseClient {
  if (client) return client;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new HttpError(503, 'La base de datos no está configurada.');
  client = createClient(url, key, {
    auth: { autoRefreshToken: false, persistSession: false },
    // Next 14 guarda para siempre las consultas GET de las rutas de la API en su caché de datos, aunque la ruta sea
    // dinámica: la agenda, los pacientes y los servicios se verían viejos. Toda consulta a la base va sin caché.
    global: { fetch: (input, init) => fetch(input, { ...init, cache: 'no-store' }) },
  });
  return client;
}

/** Convierte errores de PostgREST en mensajes que el doctor entienda. */
function dbError(error: { code?: string; message?: string }): Error {
  if (error.code === 'PGRST205' || error.code === '42P01') {
    return new HttpError(503, 'Faltan las tablas en Supabase. Ejecuta npm run configurar (o supabase/schema.sql).');
  }
  if (error.code === '42703' || error.code === 'PGRST204') {
    return new HttpError(503, 'La base de datos está desactualizada. Vuelve a ejecutar supabase/schema.sql en Supabase.');
  }
  return Object.assign(new Error(error.message || 'Error de base de datos'), { code: error.code });
}

/** El rol "admin" o la columna must_change_password no existen todavía: falta actualizar la base. */
function staffSchemaError<E extends { code?: string; message?: string } | null>(error: E): E {
  if (error && (error.code === '23514' || error.code === '42703' || error.code === 'PGRST204')) {
    throw new HttpError(503, 'Falta actualizar la base para el equipo: ejecuta supabase/migraciones/2026-12-11-equipo.sql en Supabase.');
  }
  return error;
}

/** Tablas de Google Calendar y avisos aún sin crear: mensaje que dice qué ejecutar. */
function settingsData<T>(result: { data: T | null; error: { code?: string; message?: string } | null }): T {
  if (result.error && ['42P01', 'PGRST205'].includes(result.error.code ?? '')) {
    throw new HttpError(
      503,
      'Falta actualizar la base para Google Calendar y los avisos: ejecuta supabase/migraciones/2026-12-11-google-y-avisos.sql en Supabase.'
    );
  }
  return data(result);
}

function toStaff(row: any): StaffUser {
  return {
    id: row.id,
    email: row.email,
    name: row.name,
    role: row.role,
    passwordHash: row.password_hash,
    active: row.active,
    mustChangePassword: Boolean(row.must_change_password),
    lastLoginAt: row.last_login_at ?? null,
    createdAt: row.created_at ?? null,
  };
}

const withoutHash = ({ passwordHash: _hash, ...member }: StaffUser): StaffMember => member;

function toPushSubscription(row: any): PushSubscriptionRecord {
  return {
    id: row.id,
    staffId: row.staff_id,
    endpoint: row.endpoint,
    p256dh: row.p256dh,
    auth: row.auth,
    device: row.device ?? null,
    createdAt: row.created_at,
  };
}

function data<T>(result: { data: T | null; error: { code?: string; message?: string } | null }): T {
  if (result.error) throw dbError(result.error);
  return result.data as T;
}

const one = <T,>(value: T | T[] | null | undefined): T | null => (Array.isArray(value) ? value[0] ?? null : value ?? null);
const fullName = (p: { first_name?: string | null; last_name?: string | null } | null) =>
  p ? [p.first_name, p.last_name].filter(Boolean).join(' ') : '';
const normalize = (text: string) =>
  text
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase();

// ---------------------------------------------------------------------------
// Mapeos fila ↔ dominio
// ---------------------------------------------------------------------------

const AGENDA_FIELDS =
  'id, patient_id, service_id, start_at, end_at, status, payment_method, patient_notes, contact_name, contact_phone, services(name), patients(first_name, last_name, cedula, phone)';

function toAgenda(row: any): AgendaItem {
  const patient = one(row.patients);
  const service = one(row.services);
  return {
    id: row.id,
    patientId: row.patient_id,
    serviceId: row.service_id,
    serviceName: service?.name ?? null,
    startAt: row.start_at,
    endAt: row.end_at,
    clinicDate: clinicDateOf(row.start_at),
    status: row.status,
    notes: row.patient_notes ?? null,
    patientName: row.contact_name || fullName(patient) || 'Sin nombre',
    patientPhone: row.contact_phone || patient?.phone || null,
    patientCedula: patient?.cedula ?? null,
    paymentMethod: row.payment_method ?? null,
  };
}

function toService(row: any): Service {
  return {
    id: row.id,
    name: row.name,
    description: row.description ?? null,
    durationMinutes: row.duration_minutes,
    priceUsd: Number(row.price_usd),
    isActive: row.is_active !== false,
  };
}

function toPatient(row: any): Patient {
  return {
    id: row.id,
    idType: row.id_type ?? 'CEDULA',
    cedula: row.cedula,
    firstName: row.first_name,
    lastName: row.last_name,
    birthDate: row.birth_date ?? null,
    phone: row.phone,
    email: row.email ?? null,
    address: row.address ?? null,
    bloodType: row.blood_type ?? null,
    allergies: row.allergies ?? null,
    personalHistory: row.personal_history ?? null,
    surgicalHistory: row.surgical_history ?? null,
    familyHistory: row.family_history ?? null,
    menarche: row.menarche_age ?? null,
    cycles: row.cycles ?? null,
    contraception: row.contraception ?? null,
    gestas: row.gestas ?? 0,
    partos: row.partos ?? 0,
    abortos: row.abortos ?? 0,
    cesareas: row.cesareas ?? 0,
    fum: row.fum ?? null,
    fppUltrasound: row.fpp_eco ?? null,
    pregnant: Boolean(row.pregnant),
    lastPap: row.last_pap ?? null,
    notes: row.notes ?? null,
    archivedAt: row.archived_at ?? null,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function patientRow(p: PatientInput) {
  return {
    id_type: p.idType,
    cedula: p.cedula,
    first_name: p.firstName,
    last_name: p.lastName,
    birth_date: p.birthDate,
    gender: 'F',
    phone: p.phone,
    email: p.email,
    address: p.address,
    blood_type: p.bloodType,
    allergies: p.allergies,
    personal_history: p.personalHistory,
    surgical_history: p.surgicalHistory,
    family_history: p.familyHistory,
    menarche_age: p.menarche,
    cycles: p.cycles,
    contraception: p.contraception,
    gestas: p.gestas,
    partos: p.partos,
    abortos: p.abortos,
    cesareas: p.cesareas,
    fum: p.fum,
    fpp_eco: p.fppUltrasound,
    pregnant: p.pregnant,
    last_pap: p.lastPap,
    notes: p.notes,
  };
}

const PATIENT_LIST_FIELDS =
  'id, id_type, cedula, first_name, last_name, phone, birth_date, pregnant, fum, fpp_eco, allergies, archived_at, created_at';

function toListItem(row: any, lastVisit: string | null): PatientListItem {
  return {
    id: row.id,
    idType: row.id_type ?? 'CEDULA',
    cedula: row.cedula,
    firstName: row.first_name,
    lastName: row.last_name,
    phone: row.phone,
    birthDate: row.birth_date ?? null,
    pregnant: Boolean(row.pregnant),
    fum: row.fum ?? null,
    fppUltrasound: row.fpp_eco ?? null,
    allergies: row.allergies ?? null,
    archivedAt: row.archived_at ?? null,
    createdAt: row.created_at,
    lastVisit,
  };
}

function toEvolution(row: any): Evolution {
  return {
    id: row.id,
    patientId: row.patient_id,
    appointmentId: row.appointment_id ?? null,
    visitAt: row.visit_at,
    reason: row.reason,
    vitals: row.vitals ?? {},
    physicalExam: row.physical_exam ?? null,
    diagnoses: Array.isArray(row.diagnoses) ? row.diagnoses : [],
    plan: row.plan ?? null,
    createdBy: row.created_by ?? null,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function evolutionRow(input: EvolutionInput) {
  return {
    visit_at: input.visitAt,
    appointment_id: input.appointmentId,
    reason: input.reason,
    vitals: input.vitals,
    physical_exam: input.physicalExam,
    diagnoses: input.diagnoses,
    plan: input.plan,
  };
}

function toAttachment(row: any): Attachment {
  return {
    id: row.id,
    patientId: row.patient_id,
    evolutionId: row.evolution_id ?? null,
    kind: row.kind,
    fileName: row.file_name,
    mimeType: row.mime_type,
    sizeBytes: Number(row.size_bytes),
    storagePath: row.storage_path,
    description: row.description ?? null,
    createdAt: row.created_at,
  };
}

const PRESCRIPTION_FIELDS =
  'id, folio, patient_id, evolution_id, issued_at, diagnosis, items, instructions, next_visit, created_at, patients(first_name, last_name, cedula, birth_date, phone)';

function toPrescription(row: any): Prescription {
  const patient = one(row.patients);
  return {
    id: row.id,
    folio: Number(row.folio),
    patientId: row.patient_id,
    evolutionId: row.evolution_id ?? null,
    issuedAt: row.issued_at,
    diagnosis: row.diagnosis ?? null,
    items: Array.isArray(row.items) ? row.items : [],
    instructions: row.instructions ?? null,
    nextVisit: row.next_visit ?? null,
    createdAt: row.created_at,
    patientName: fullName(patient) || 'Paciente',
    patientCedula: patient?.cedula ?? '',
    patientBirthDate: patient?.birth_date ?? null,
    patientPhone: patient?.phone ?? null,
  };
}

function toTemplate(row: any): PrescriptionTemplate {
  return {
    id: row.id,
    name: row.name,
    diagnosis: row.diagnosis ?? null,
    items: Array.isArray(row.items) ? row.items : [],
    instructions: row.instructions ?? null,
    createdAt: row.created_at,
  };
}

const CHARGE_FIELDS =
  'id, folio, patient_id, appointment_id, concept, amount, method, status, charged_on, paid_at, notes, billing, invoice_status, sri_access_key, sri_authorization, created_at, patients(first_name, last_name)';

function toCharge(row: any): Charge {
  const patient = one(row.patients);
  return {
    id: row.id,
    folio: Number(row.folio),
    patientId: row.patient_id ?? null,
    appointmentId: row.appointment_id ?? null,
    concept: row.concept,
    amount: Number(row.amount),
    method: row.method,
    status: row.status,
    chargedOn: row.charged_on,
    paidAt: row.paid_at ?? null,
    notes: row.notes ?? null,
    billing: row.billing ?? null,
    invoiceStatus: row.invoice_status ?? 'SIN_FACTURA',
    sriAccessKey: row.sri_access_key ?? null,
    sriAuthorization: row.sri_authorization ?? null,
    createdAt: row.created_at,
    patientName: patient ? fullName(patient) : null,
  };
}

function chargeRow(patch: ChargePatch) {
  const row: Record<string, unknown> = {};
  if (patch.patientId !== undefined) row.patient_id = patch.patientId;
  if (patch.appointmentId !== undefined) row.appointment_id = patch.appointmentId;
  if (patch.concept !== undefined) row.concept = patch.concept;
  if (patch.amount !== undefined) row.amount = patch.amount;
  if (patch.method !== undefined) row.method = patch.method;
  if (patch.status !== undefined) row.status = patch.status;
  if (patch.chargedOn !== undefined) row.charged_on = patch.chargedOn;
  if (patch.notes !== undefined) row.notes = patch.notes;
  if (patch.billing !== undefined) row.billing = patch.billing;
  if (patch.invoiceStatus !== undefined) row.invoice_status = patch.invoiceStatus;
  if (patch.sriAccessKey !== undefined) row.sri_access_key = patch.sriAccessKey;
  if (patch.sriAuthorization !== undefined) row.sri_authorization = patch.sriAuthorization;
  return row;
}

function toPost(row: any): Post {
  return {
    id: row.id,
    imageUrl: row.image_url,
    imagePath: row.image_path,
    caption: row.caption ?? null,
    linkUrl: row.link_url ?? null,
    network: row.network ?? null,
    createdAt: row.created_at,
  };
}

function safeName(name: string): string {
  return name.replace(/[^\w.-]+/g, '_').slice(-80) || 'archivo';
}

// ---------------------------------------------------------------------------
// Repositorio
// ---------------------------------------------------------------------------

export class SupabaseRepository implements Repository {
  readonly mode = 'supabase' as const;

  // --- Equipo
  // select('*'): el ingreso sigue funcionando aunque la base aún no tenga las columnas nuevas
  async findStaffByEmail(email: string): Promise<StaffUser | null> {
    const row = data(await sb().from('staff_users').select('*').eq('email', email.trim().toLowerCase()).maybeSingle());
    return row ? toStaff(row) : null;
  }

  async getStaff(id: string): Promise<StaffUser | null> {
    const row = data(await sb().from('staff_users').select('*').eq('id', id).maybeSingle());
    return row ? toStaff(row) : null;
  }

  async listStaff(): Promise<StaffMember[]> {
    const rows = data(await sb().from('staff_users').select('*').order('created_at')) as any[];
    return rows.map((row) => withoutHash(toStaff(row)));
  }

  async createStaff(input: NewStaff): Promise<StaffMember> {
    const { data: row, error } = await sb()
      .from('staff_users')
      .insert({
        email: input.email.trim().toLowerCase(),
        name: input.name,
        role: input.role,
        password_hash: input.passwordHash,
        active: true,
        must_change_password: input.mustChangePassword,
      })
      .select('*')
      .single();
    if (error?.code === '23505') throw conflict('Ya existe una cuenta con ese correo.');
    return withoutHash(toStaff(data({ data: row, error: staffSchemaError(error) })));
  }

  async updateStaff(id: string, change: StaffChange): Promise<StaffMember | null> {
    const row: Record<string, unknown> = { updated_at: new Date().toISOString() };
    if (change.name !== undefined) row.name = change.name;
    if (change.role !== undefined) row.role = change.role;
    if (change.active !== undefined) row.active = change.active;
    if (change.passwordHash !== undefined) row.password_hash = change.passwordHash;
    if (change.mustChangePassword !== undefined) row.must_change_password = change.mustChangePassword;
    const { data: updated, error } = await sb().from('staff_users').update(row).eq('id', id).select('*').maybeSingle();
    const result = data({ data: updated, error: staffSchemaError(error) });
    return result ? withoutHash(toStaff(result)) : null;
  }

  async touchStaffLogin(id: string): Promise<void> {
    await sb().from('staff_users').update({ last_login_at: new Date().toISOString() }).eq('id', id);
  }

  // --- Ajustes
  async getSetting<T = unknown>(key: string): Promise<T | null> {
    const row = settingsData(await sb().from('clinic_settings').select('value').eq('key', key).maybeSingle()) as any;
    return row ? (row.value as T) : null;
  }

  async saveSetting(key: string, value: unknown): Promise<void> {
    settingsData(await sb().from('clinic_settings').upsert({ key, value, updated_at: new Date().toISOString() }, { onConflict: 'key' }));
  }

  async deleteSetting(key: string): Promise<void> {
    settingsData(await sb().from('clinic_settings').delete().eq('key', key));
  }

  async initSetting<T>(key: string, value: T): Promise<T> {
    settingsData(await sb().from('clinic_settings').upsert({ key, value }, { onConflict: 'key', ignoreDuplicates: true }));
    return (await this.getSetting<T>(key)) ?? value;
  }

  // --- Avisos (Web Push)
  async listPushSubscriptions(staffId?: string): Promise<PushSubscriptionRecord[]> {
    let query = sb().from('push_subscriptions').select('*').order('created_at');
    if (staffId) query = query.eq('staff_id', staffId);
    return (settingsData(await query) as any[]).map(toPushSubscription);
  }

  async savePushSubscription(input: Omit<PushSubscriptionRecord, 'id' | 'createdAt'>): Promise<PushSubscriptionRecord> {
    const row = settingsData(
      await sb()
        .from('push_subscriptions')
        .upsert(
          { staff_id: input.staffId, endpoint: input.endpoint, p256dh: input.p256dh, auth: input.auth, device: input.device },
          { onConflict: 'endpoint' }
        )
        .select('*')
        .single()
    );
    return toPushSubscription(row);
  }

  async deletePushSubscription(endpoint: string, staffId?: string): Promise<boolean> {
    let query = sb().from('push_subscriptions').delete().eq('endpoint', endpoint);
    if (staffId) query = query.eq('staff_id', staffId);
    return (settingsData(await query.select('id')) as any[]).length > 0;
  }

  // --- Servicios
  async listServices(options: { includeInactive?: boolean } = {}): Promise<Service[]> {
    let query = sb().from('services').select('id, name, description, duration_minutes, price_usd, is_active').order('name');
    if (!options.includeInactive) query = query.eq('is_active', true);
    return (data(await query) as any[]).map(toService);
  }

  async getService(id: string): Promise<Service | null> {
    const row = data(await sb().from('services').select('id, name, description, duration_minutes, price_usd, is_active').eq('id', id).maybeSingle());
    return row ? toService(row) : null;
  }

  // --- Agenda
  async listAgenda(range: InstantRange): Promise<AgendaItem[]> {
    const rows = data(
      await sb().from('appointments').select(AGENDA_FIELDS).gte('start_at', range.from).lt('start_at', range.to).order('start_at')
    ) as any[];
    return rows.map(toAgenda);
  }

  async listPatientAppointments(patientId: string): Promise<AgendaItem[]> {
    const rows = data(
      await sb().from('appointments').select(AGENDA_FIELDS).eq('patient_id', patientId).order('start_at', { ascending: false }).limit(100)
    ) as any[];
    return rows.map(toAgenda);
  }

  async getAppointment(id: string): Promise<AgendaItem | null> {
    const row = data(await sb().from('appointments').select(AGENDA_FIELDS).eq('id', id).maybeSingle());
    return row ? toAgenda(row) : null;
  }

  async busyRanges(range: InstantRange, options: { excludeAppointmentId?: string } = {}) {
    let appointments = sb()
      .from('appointments')
      .select('id, start_at, end_at')
      .in('status', ACTIVE_STATUSES)
      .lt('start_at', range.to)
      .gt('end_at', range.from);
    if (options.excludeAppointmentId) appointments = appointments.neq('id', options.excludeAppointmentId);
    const [a, b] = await Promise.all([
      appointments,
      sb().from('blocked_slots').select('start_at, end_at').lt('start_at', range.to).gt('end_at', range.from),
    ]);
    return [
      ...(data(a) as any[]).map((r) => ({ start: Date.parse(r.start_at), end: Date.parse(r.end_at), kind: 'cita' as const })),
      ...(data(b) as any[]).map((r) => ({ start: Date.parse(r.start_at), end: Date.parse(r.end_at), kind: 'bloqueo' as const })),
    ];
  }

  async countActiveFutureAppointments(patientId: string, nowIso: string): Promise<number> {
    const { count, error } = await sb()
      .from('appointments')
      .select('id', { count: 'exact', head: true })
      .eq('patient_id', patientId)
      .in('status', ACTIVE_STATUSES)
      .gt('start_at', nowIso);
    if (error) throw dbError(error);
    return count ?? 0;
  }

  async createAppointment(input: NewAppointment): Promise<AgendaItem> {
    const { data: row, error } = await sb()
      .from('appointments')
      .insert({
        patient_id: input.patientId,
        service_id: input.serviceId,
        start_at: input.startAt,
        end_at: input.endAt,
        status: input.status,
        patient_notes: input.notes,
        contact_name: input.contactName,
        contact_phone: input.contactPhone,
        payment_method: input.paymentMethod,
      })
      .select(AGENDA_FIELDS)
      .single();
    if (error?.code === '23505') throw conflict('Ya hay otra cita a esa misma hora.', { slotTaken: true });
    if (error) throw dbError(error);
    return toAgenda(row);
  }

  async updateAppointment(id: string, patch: { status?: AppointmentStatus; notes?: string | null }) {
    const update: Record<string, unknown> = {};
    if (patch.status) update.status = patch.status;
    if (patch.notes !== undefined) update.patient_notes = patch.notes;
    const { data: row, error } = await sb().from('appointments').update(update).eq('id', id).select(AGENDA_FIELDS).maybeSingle();
    if (error?.code === '23505') throw conflict('Ese horario ya está ocupado por otra cita.');
    if (error) throw dbError(error);
    return row ? toAgenda(row) : null;
  }

  async listBlocks(range: InstantRange): Promise<Block[]> {
    const rows = data(
      await sb().from('blocked_slots').select('id, start_at, end_at, reason').lt('start_at', range.to).gt('end_at', range.from).order('start_at')
    ) as any[];
    return rows.map((r) => ({ id: r.id, startAt: r.start_at, endAt: r.end_at, reason: r.reason ?? null }));
  }

  async createBlock(input: { startAt: string; endAt: string; reason: string | null }): Promise<Block> {
    const r = data(
      await sb()
        .from('blocked_slots')
        .insert({ start_at: input.startAt, end_at: input.endAt, reason: input.reason })
        .select('id, start_at, end_at, reason')
        .single()
    ) as any;
    return { id: r.id, startAt: r.start_at, endAt: r.end_at, reason: r.reason ?? null };
  }

  async deleteBlock(id: string): Promise<boolean> {
    const rows = data(await sb().from('blocked_slots').delete().eq('id', id).select('id')) as any[];
    return rows.length > 0;
  }

  // --- Pacientes
  async listPatients(options: { q?: string; archived?: boolean; limit?: number }): Promise<PatientListItem[]> {
    let query = sb()
      .from('patients')
      .select(PATIENT_LIST_FIELDS)
      .order('last_name')
      .order('first_name')
      .limit(options.limit ?? 200);
    query = options.archived ? query.not('archived_at', 'is', null) : query.is('archived_at', null);
    // search_text = nombres + apellidos + cédula + teléfono, en minúsculas y sin tildes (trigger en la base)
    for (const term of normalize(options.q ?? '').split(/\s+/)) {
      const clean = term.replace(/[^a-z0-9+@.-]/g, '');
      if (clean) query = query.ilike('search_text', `%${clean}%`);
    }
    const rows = data(await query) as any[];
    if (rows.length === 0) return [];
    const visits = data(
      await sb().from('patient_last_visits').select('patient_id, last_visit').in('patient_id', rows.map((r) => r.id))
    ) as any[];
    const lastVisit = new Map(visits.map((v) => [v.patient_id, v.last_visit]));
    return rows.map((r) => toListItem(r, lastVisit.get(r.id) ?? null));
  }

  async countPatients(options: { createdFrom?: string } = {}): Promise<number> {
    let query = sb().from('patients').select('id', { count: 'exact', head: true }).is('archived_at', null);
    if (options.createdFrom) query = query.gte('created_at', options.createdFrom);
    const { count, error } = await query;
    if (error) throw dbError(error);
    return count ?? 0;
  }

  async listPregnant(): Promise<PatientListItem[]> {
    const rows = data(
      await sb().from('patients').select(PATIENT_LIST_FIELDS).eq('pregnant', true).is('archived_at', null).limit(500)
    ) as any[];
    return rows.map((r) => toListItem(r, null));
  }

  async getPatient(id: string): Promise<Patient | null> {
    const row = data(await sb().from('patients').select('*').eq('id', id).maybeSingle());
    return row ? toPatient(row) : null;
  }

  async findPatientByCedula(cedula: string): Promise<Patient | null> {
    const row = data(await sb().from('patients').select('*').eq('cedula', cedula).maybeSingle());
    return row ? toPatient(row) : null;
  }

  async createPatient(input: PatientInput): Promise<Patient> {
    const { data: row, error } = await sb().from('patients').insert(patientRow(input)).select('*').single();
    if (error?.code === '23505') {
      const existing = await this.findPatientByCedula(input.cedula);
      throw conflict('Ya existe una paciente con esa cédula.', { existingId: existing?.id });
    }
    if (error) throw dbError(error);
    return toPatient(row);
  }

  async updatePatient(id: string, patch: { data?: PatientInput; archived?: boolean }): Promise<Patient | null> {
    const update: Record<string, unknown> = patch.data ? patientRow(patch.data) : {};
    if (patch.archived !== undefined) update.archived_at = patch.archived ? new Date().toISOString() : null;
    const { data: row, error } = await sb().from('patients').update(update).eq('id', id).select('*').maybeSingle();
    if (error?.code === '23505') {
      const existing = patch.data ? await this.findPatientByCedula(patch.data.cedula) : null;
      throw conflict('Ya existe otra paciente con esa cédula.', { existingId: existing?.id });
    }
    if (error) throw dbError(error);
    return row ? toPatient(row) : null;
  }

  async patientHasRecords(id: string): Promise<boolean> {
    const tables = ['appointments', 'evolutions', 'prescriptions', 'charges', 'attachments'];
    const counts = await Promise.all(
      tables.map(async (table) => {
        const { count, error } = await sb().from(table).select('id', { count: 'exact', head: true }).eq('patient_id', id);
        if (error) throw dbError(error);
        return count ?? 0;
      })
    );
    return counts.some((n) => n > 0);
  }

  async deletePatient(id: string): Promise<boolean> {
    const rows = data(await sb().from('patients').delete().eq('id', id).select('id')) as any[];
    return rows.length > 0;
  }

  // --- Evoluciones
  async listEvolutions(patientId: string): Promise<Evolution[]> {
    const rows = data(
      await sb().from('evolutions').select('*').eq('patient_id', patientId).order('visit_at', { ascending: false })
    ) as any[];
    return rows.map(toEvolution);
  }

  async getEvolution(id: string): Promise<Evolution | null> {
    const row = data(await sb().from('evolutions').select('*').eq('id', id).maybeSingle());
    return row ? toEvolution(row) : null;
  }

  async createEvolution(patientId: string, input: EvolutionInput, createdBy: string | null): Promise<Evolution> {
    const row = data(
      await sb()
        .from('evolutions')
        .insert({ ...evolutionRow(input), patient_id: patientId, created_by: createdBy })
        .select('*')
        .single()
    );
    return toEvolution(row);
  }

  async updateEvolution(id: string, input: EvolutionInput): Promise<Evolution | null> {
    const row = data(await sb().from('evolutions').update(evolutionRow(input)).eq('id', id).select('*').maybeSingle());
    return row ? toEvolution(row) : null;
  }

  async deleteEvolution(id: string): Promise<boolean> {
    const rows = data(await sb().from('evolutions').delete().eq('id', id).select('id')) as any[];
    return rows.length > 0;
  }

  // --- Archivos clínicos (bucket privado)
  async listAttachments(patientId: string): Promise<Attachment[]> {
    const rows = data(
      await sb().from('attachments').select('*').eq('patient_id', patientId).order('created_at', { ascending: false })
    ) as any[];
    return rows.map(toAttachment);
  }

  async getAttachment(id: string): Promise<Attachment | null> {
    const row = data(await sb().from('attachments').select('*').eq('id', id).maybeSingle());
    return row ? toAttachment(row) : null;
  }

  async createAttachment(meta: NewAttachment, bytes: Uint8Array): Promise<Attachment> {
    const id = randomUUID();
    const storagePath = `${meta.patientId}/${id}-${safeName(meta.fileName)}`;
    const upload = await sb().storage.from(CLINICAL_BUCKET).upload(storagePath, bytes, {
      contentType: meta.mimeType,
      upsert: false,
    });
    if (upload.error) {
      throw new HttpError(500, 'No se pudo subir el archivo. Revisa que exista el bucket privado "clinical-files".');
    }
    const { data: row, error } = await sb()
      .from('attachments')
      .insert({
        id,
        patient_id: meta.patientId,
        evolution_id: meta.evolutionId,
        kind: meta.kind,
        file_name: meta.fileName,
        mime_type: meta.mimeType,
        size_bytes: bytes.byteLength,
        storage_path: storagePath,
        description: meta.description,
      })
      .select('*')
      .single();
    if (error) {
      await sb().storage.from(CLINICAL_BUCKET).remove([storagePath]);
      throw dbError(error);
    }
    return toAttachment(row);
  }

  async readAttachment(attachment: Attachment): Promise<StoredFile> {
    // Enlace firmado de 2 minutos: el archivo no pasa por la función (sin límite de tamaño)
    const { data: signed, error } = await sb().storage.from(CLINICAL_BUCKET).createSignedUrl(attachment.storagePath, 120);
    if (error || !signed) throw new HttpError(404, 'No se encontró el archivo.');
    return { redirectUrl: signed.signedUrl };
  }

  async deleteAttachment(id: string): Promise<boolean> {
    const row = data(await sb().from('attachments').delete().eq('id', id).select('storage_path').maybeSingle()) as any;
    if (!row) return false;
    await sb().storage.from(CLINICAL_BUCKET).remove([row.storage_path]);
    return true;
  }

  // --- Recetas
  async listPrescriptions(options: { patientId?: string; limit?: number }): Promise<Prescription[]> {
    let query = sb()
      .from('prescriptions')
      .select(PRESCRIPTION_FIELDS)
      .order('issued_at', { ascending: false })
      .limit(options.limit ?? 50);
    if (options.patientId) query = query.eq('patient_id', options.patientId);
    return (data(await query) as any[]).map(toPrescription);
  }

  async countPrescriptions(range?: InstantRange): Promise<number> {
    let query = sb().from('prescriptions').select('id', { count: 'exact', head: true });
    if (range) query = query.gte('issued_at', range.from).lt('issued_at', range.to);
    const { count, error } = await query;
    if (error) throw dbError(error);
    return count ?? 0;
  }

  async getPrescription(id: string): Promise<Prescription | null> {
    const row = data(await sb().from('prescriptions').select(PRESCRIPTION_FIELDS).eq('id', id).maybeSingle());
    return row ? toPrescription(row) : null;
  }

  async createPrescription(input: PrescriptionInput, createdBy: string | null): Promise<Prescription> {
    const row = data(
      await sb()
        .from('prescriptions')
        .insert({
          patient_id: input.patientId,
          evolution_id: input.evolutionId,
          diagnosis: input.diagnosis,
          items: input.items,
          instructions: input.instructions,
          next_visit: input.nextVisit,
          created_by: createdBy,
        })
        .select(PRESCRIPTION_FIELDS)
        .single()
    );
    return toPrescription(row);
  }

  async deletePrescription(id: string): Promise<boolean> {
    const rows = data(await sb().from('prescriptions').delete().eq('id', id).select('id')) as any[];
    return rows.length > 0;
  }

  async listTemplates(): Promise<PrescriptionTemplate[]> {
    return (data(await sb().from('prescription_templates').select('*').order('name')) as any[]).map(toTemplate);
  }

  async createTemplate(input: TemplateInput): Promise<PrescriptionTemplate> {
    const row = data(
      await sb()
        .from('prescription_templates')
        .insert({ name: input.name, diagnosis: input.diagnosis, items: input.items, instructions: input.instructions })
        .select('*')
        .single()
    );
    return toTemplate(row);
  }

  async deleteTemplate(id: string): Promise<boolean> {
    const rows = data(await sb().from('prescription_templates').delete().eq('id', id).select('id')) as any[];
    return rows.length > 0;
  }

  // --- Cobros
  async listCharges(options: { from?: string; to?: string; patientId?: string }): Promise<Charge[]> {
    let query = sb()
      .from('charges')
      .select(CHARGE_FIELDS)
      .order('charged_on', { ascending: false })
      .order('folio', { ascending: false })
      .limit(2000);
    if (options.from) query = query.gte('charged_on', options.from);
    if (options.to) query = query.lte('charged_on', options.to);
    if (options.patientId) query = query.eq('patient_id', options.patientId);
    return (data(await query) as any[]).map(toCharge);
  }

  async getCharge(id: string): Promise<Charge | null> {
    const row = data(await sb().from('charges').select(CHARGE_FIELDS).eq('id', id).maybeSingle());
    return row ? toCharge(row) : null;
  }

  async createCharge(input: ChargeInput): Promise<Charge> {
    const row = data(
      await sb()
        .from('charges')
        .insert({ ...chargeRow(input), paid_at: input.status === 'PAGADO' ? new Date().toISOString() : null })
        .select(CHARGE_FIELDS)
        .single()
    );
    return toCharge(row);
  }

  async updateCharge(id: string, patch: ChargePatch): Promise<Charge | null> {
    const current = await this.getCharge(id);
    if (!current) return null;
    const update = chargeRow(patch);
    if (patch.status === 'PAGADO' && current.status !== 'PAGADO') update.paid_at = new Date().toISOString();
    if (patch.status === 'PENDIENTE') update.paid_at = null;
    const row = data(await sb().from('charges').update(update).eq('id', id).select(CHARGE_FIELDS).maybeSingle());
    return row ? toCharge(row) : null;
  }

  async deleteCharge(id: string): Promise<boolean> {
    const rows = data(await sb().from('charges').delete().eq('id', id).select('id')) as any[];
    return rows.length > 0;
  }

  // --- Autocompletado: solo las columnas de texto libre, de lo más reciente
  async listTextSamples(): Promise<TextSamples> {
    const [patients, evolutions, prescriptions] = await Promise.all([
      sb()
        .from('patients')
        .select('allergies, personal_history, surgical_history, family_history, cycles, contraception')
        .order('updated_at', { ascending: false })
        .limit(1000),
      sb().from('evolutions').select('reason, physical_exam, plan').order('visit_at', { ascending: false }).limit(1500),
      sb().from('prescriptions').select('items, instructions').order('issued_at', { ascending: false }).limit(1000),
    ]);
    return {
      patients: (data(patients) as any[]).map((r) => ({
        allergies: r.allergies,
        personalHistory: r.personal_history,
        surgicalHistory: r.surgical_history,
        familyHistory: r.family_history,
        cycles: r.cycles,
        contraception: r.contraception,
      })),
      evolutions: (data(evolutions) as any[]).map((r) => ({ reason: r.reason, physicalExam: r.physical_exam, plan: r.plan })),
      prescriptions: (data(prescriptions) as any[]).map((r) => ({
        items: Array.isArray(r.items) ? r.items : [],
        instructions: r.instructions,
      })),
    };
  }

  // --- Publicaciones (bucket público "posts")
  async listPosts(limit: number): Promise<Post[]> {
    const rows = data(
      await sb()
        .from('posts')
        .select('id, image_url, image_path, caption, link_url, network, created_at')
        .eq('is_active', true)
        .order('created_at', { ascending: false })
        .limit(limit)
    ) as any[];
    return rows.map(toPost);
  }

  async createPost(input: NewPost): Promise<Post> {
    const imagePath = `${randomUUID()}.${input.extension}`;
    const upload = await sb().storage.from(POSTS_BUCKET).upload(imagePath, input.bytes, { contentType: input.contentType, upsert: false });
    if (upload.error) throw new HttpError(500, 'No se pudo subir la imagen.');
    const { data: publicUrl } = sb().storage.from(POSTS_BUCKET).getPublicUrl(imagePath);
    const { data: row, error } = await sb()
      .from('posts')
      .insert({
        image_path: imagePath,
        image_url: publicUrl.publicUrl,
        caption: input.caption,
        link_url: input.linkUrl,
        network: input.network,
      })
      .select('id, image_url, image_path, caption, link_url, network, created_at')
      .single();
    if (error) {
      await sb().storage.from(POSTS_BUCKET).remove([imagePath]);
      throw dbError(error);
    }
    return toPost(row);
  }

  async deletePost(id: string): Promise<boolean> {
    const row = data(await sb().from('posts').delete().eq('id', id).select('image_path').maybeSingle()) as any;
    if (!row) return false;
    await sb().storage.from(POSTS_BUCKET).remove([row.image_path]);
    return true;
  }

  async readPostImage(): Promise<StoredFile | null> {
    return null;
  }
}
