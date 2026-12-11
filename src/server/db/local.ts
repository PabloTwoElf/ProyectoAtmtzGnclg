/**
 * Modo local: los datos viven en .data/gyneac-demo.json y los archivos en .data/files/.
 * Sirve para probar todo el sistema en tu PC sin Supabase. La carpeta .data/ no se sube a git.
 * Para empezar de cero con datos de prueba nuevos: borra la carpeta .data/.
 */
import { existsSync, promises as fs, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { hashPassword } from '../auth/password';
import { badRequest, conflict } from '../errors';
import { DOCTOR } from '@/config/clinic';
import { clinicDateOf, todayInClinic } from '@/lib/schedule';
import { ACTIVE_STATUSES } from '@/lib/medical/types';
import type {
  AgendaItem,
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
import type { AppointmentRow, ChargeRow, LocalDb, PrescriptionRow } from './local-types';
import { buildSeed } from './seed';

const DATA_DIR = path.resolve(process.env.LOCAL_DATA_DIR || path.join(process.cwd(), '.data'));
const DB_FILE = path.join(DATA_DIR, 'gyneac-demo.json');
const FILES_DIR = path.join(DATA_DIR, 'files');

interface LocalState {
  queue: Promise<unknown>;
  cache: { key: string; db: LocalDb } | null;
  seeding: Promise<void> | null;
  envUser: { key: string; user: Promise<StaffUser> } | null;
}

const globalState = globalThis as unknown as { __gyneacLocal?: LocalState };
const state: LocalState = (globalState.__gyneacLocal ??= { queue: Promise.resolve(), cache: null, seeding: null, envUser: null });

// ---------------------------------------------------------------------------
// Archivo JSON
// ---------------------------------------------------------------------------

function fileKey(): string {
  const stats = statSync(DB_FILE);
  return `${stats.mtimeMs}:${stats.size}`;
}

function safeName(name: string): string {
  return name.replace(/[^\w.-]+/g, '_').slice(-80) || 'archivo';
}

async function writeFileAtomic(file: string, contents: string | Uint8Array) {
  await fs.mkdir(path.dirname(file), { recursive: true });
  const temp = `${file}.${process.pid}.${Date.now()}.tmp`;
  await fs.writeFile(temp, contents);
  for (let attempt = 0; ; attempt++) {
    try {
      await fs.rename(temp, file);
      return;
    } catch (error) {
      // En Windows el antivirus o un lector puede bloquear el archivo un instante
      if (attempt >= 4) throw error;
      await new Promise((resolve) => setTimeout(resolve, 40 * (attempt + 1)));
    }
  }
}

async function save(db: LocalDb) {
  await writeFileAtomic(DB_FILE, JSON.stringify(db, null, 1));
  state.cache = { key: fileKey(), db };
}

async function storePostImage(sourceRelativePath: string) {
  const source = path.join(process.cwd(), sourceRelativePath);
  if (!existsSync(source)) return null;
  const fileName = `${randomUUID()}${path.extname(source).toLowerCase() || '.jpg'}`;
  await fs.mkdir(path.join(FILES_DIR, 'posts'), { recursive: true });
  await fs.copyFile(source, path.join(FILES_DIR, 'posts', fileName));
  return { fileName, url: `/api/posts/image/${fileName}` };
}

async function ensureSeeded() {
  if (existsSync(DB_FILE)) return;
  state.seeding ??= (async () => {
    if (existsSync(DB_FILE)) return;
    const db = await buildSeed({ today: todayInClinic(), nowMs: Date.now(), storePostImage });
    await save(db);
  })().finally(() => {
    state.seeding = null;
  });
  await state.seeding;
}

async function load(): Promise<LocalDb> {
  await ensureSeeded();
  const key = fileKey();
  if (state.cache?.key === key) return state.cache.db;
  const db = JSON.parse(readFileSync(DB_FILE, 'utf8')) as LocalDb;
  upgradeDb(db);
  state.cache = { key, db };
  return db;
}

/** Datos guardados con una versión anterior: campos nuevos y, si no hay administrador, lo es el primero. */
function upgradeDb(db: LocalDb) {
  db.settings ??= {};
  db.pushSubscriptions ??= [];
  db.staff = (db.staff ?? []).map((s) => ({
    ...s,
    mustChangePassword: Boolean(s.mustChangePassword),
    lastLoginAt: s.lastLoginAt ?? null,
    createdAt: s.createdAt ?? null,
  }));
  if (db.staff.length && !db.staff.some((s) => s.role === 'admin')) db.staff[0].role = 'admin';
}

/** Lee, modifica y guarda en orden (una escritura a la vez). */
function mutate<T>(change: (db: LocalDb) => T | Promise<T>): Promise<T> {
  const run = state.queue.then(async () => {
    const db = structuredClone(await load());
    const result = await change(db);
    await save(db);
    return result;
  });
  state.queue = run.catch(() => undefined);
  return run;
}

// ---------------------------------------------------------------------------
// Utilidades
// ---------------------------------------------------------------------------

const now = () => new Date().toISOString();
const fullName = (p?: { firstName: string; lastName: string } | null) => (p ? `${p.firstName} ${p.lastName}`.trim() : '');
const normalize = (text: string) =>
  text
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase();
const overlaps = (aStart: string, aEnd: string, range: InstantRange) =>
  Date.parse(aStart) < Date.parse(range.to) && Date.parse(aEnd) > Date.parse(range.from);

function toAgenda(db: LocalDb, row: AppointmentRow): AgendaItem {
  const patient = db.patients.find((p) => p.id === row.patientId);
  const service = db.services.find((s) => s.id === row.serviceId);
  return {
    id: row.id,
    patientId: row.patientId,
    serviceId: row.serviceId,
    serviceName: service?.name ?? null,
    startAt: row.startAt,
    endAt: row.endAt,
    clinicDate: clinicDateOf(row.startAt),
    status: row.status,
    notes: row.notes,
    patientName: row.contactName || fullName(patient) || 'Sin nombre',
    patientPhone: row.contactPhone || patient?.phone || null,
    patientCedula: patient?.cedula ?? null,
    paymentMethod: row.paymentMethod,
  };
}

function toListItem(db: LocalDb, p: Patient): PatientListItem {
  const visits = db.evolutions.filter((e) => e.patientId === p.id).map((e) => e.visitAt);
  return {
    id: p.id,
    idType: p.idType,
    cedula: p.cedula,
    firstName: p.firstName,
    lastName: p.lastName,
    phone: p.phone,
    birthDate: p.birthDate,
    pregnant: p.pregnant,
    fum: p.fum,
    fppUltrasound: p.fppUltrasound,
    allergies: p.allergies,
    archivedAt: p.archivedAt,
    createdAt: p.createdAt,
    lastVisit: visits.length ? visits.sort().at(-1)! : null,
  };
}

function toPrescription(db: LocalDb, row: PrescriptionRow): Prescription {
  const patient = db.patients.find((p) => p.id === row.patientId);
  return {
    ...row,
    patientName: fullName(patient) || 'Paciente',
    patientCedula: patient?.cedula ?? '',
    patientBirthDate: patient?.birthDate ?? null,
    patientPhone: patient?.phone ?? null,
  };
}

function toCharge(db: LocalDb, row: ChargeRow): Charge {
  const patient = row.patientId ? db.patients.find((p) => p.id === row.patientId) : null;
  const { updatedAt: _updatedAt, ...rest } = row;
  return { ...rest, patientName: patient ? fullName(patient) : null };
}

function byLastName(a: { lastName: string; firstName: string }, b: { lastName: string; firstName: string }) {
  return a.lastName.localeCompare(b.lastName, 'es') || a.firstName.localeCompare(b.firstName, 'es');
}

/** Usuario del panel definido en .env.local (ADMIN_EMAIL + ADMIN_PASSWORD), solo en modo local. */
function envStaff(): Promise<StaffUser> | null {
  const email = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  const password = process.env.ADMIN_PASSWORD;
  if (!email || !password) return null;
  const key = `${email}\u0000${password}`;
  if (state.envUser?.key !== key) {
    state.envUser = {
      key,
      user: hashPassword(password).then((passwordHash) => ({
        id: '5e0e0000-0000-4000-8000-0000000000e1',
        email,
        name: process.env.ADMIN_NAME || DOCTOR.shortName,
        role: 'admin' as const,
        passwordHash,
        active: true,
        mustChangePassword: false,
        lastLoginAt: null,
        createdAt: null,
      })),
    };
  }
  return state.envUser.user;
}

// ---------------------------------------------------------------------------
// Repositorio
// ---------------------------------------------------------------------------

export class LocalRepository implements Repository {
  readonly mode = 'local' as const;

  // --- Equipo
  async findStaffByEmail(email: string): Promise<StaffUser | null> {
    const wanted = email.trim().toLowerCase();
    const fromEnv = envStaff();
    if (fromEnv) {
      const user = await fromEnv;
      if (user.email === wanted) return user;
    }
    const db = await load();
    return db.staff.find((s) => s.email.toLowerCase() === wanted) ?? null;
  }

  async getStaff(id: string): Promise<StaffUser | null> {
    const fromEnv = envStaff();
    if (fromEnv) {
      const user = await fromEnv;
      if (user.id === id) return user;
    }
    const db = await load();
    return db.staff.find((s) => s.id === id) ?? null;
  }

  async listStaff(): Promise<StaffMember[]> {
    const db = await load();
    const list = [...db.staff];
    const fromEnv = envStaff();
    if (fromEnv) {
      const user = await fromEnv;
      if (!list.some((s) => s.email === user.email)) list.unshift(user);
    }
    return list.map(({ passwordHash: _hash, ...member }) => member);
  }

  async createStaff(input: NewStaff): Promise<StaffMember> {
    const email = input.email.trim().toLowerCase();
    const fromEnv = envStaff();
    if (fromEnv && (await fromEnv).email === email) throw conflict('Ya existe una cuenta con ese correo.');
    return mutate((db) => {
      if (db.staff.some((s) => s.email.toLowerCase() === email)) throw conflict('Ya existe una cuenta con ese correo.');
      const user: StaffUser = {
        id: randomUUID(),
        email,
        name: input.name,
        role: input.role,
        passwordHash: input.passwordHash,
        active: true,
        mustChangePassword: input.mustChangePassword,
        lastLoginAt: null,
        createdAt: now(),
      };
      db.staff.push(user);
      const { passwordHash: _hash, ...member } = user;
      return member;
    });
  }

  async updateStaff(id: string, change: StaffChange): Promise<StaffMember | null> {
    const fromEnv = envStaff();
    if (fromEnv && (await fromEnv).id === id) {
      throw badRequest('Esta cuenta sale de ADMIN_EMAIL y ADMIN_PASSWORD en .env.local: cámbiala allí.');
    }
    return mutate((db) => {
      const user = db.staff.find((s) => s.id === id);
      if (!user) return null;
      Object.assign(user, Object.fromEntries(Object.entries(change).filter(([, value]) => value !== undefined)));
      const { passwordHash: _hash, ...member } = user;
      return member;
    });
  }

  async touchStaffLogin(id: string): Promise<void> {
    await mutate((db) => {
      const user = db.staff.find((s) => s.id === id);
      if (user) user.lastLoginAt = now();
    });
  }

  // --- Ajustes
  async getSetting<T = unknown>(key: string): Promise<T | null> {
    const db = await load();
    return (db.settings[key] as T | undefined) ?? null;
  }

  async saveSetting(key: string, value: unknown): Promise<void> {
    await mutate((db) => {
      db.settings[key] = value;
    });
  }

  async deleteSetting(key: string): Promise<void> {
    await mutate((db) => {
      delete db.settings[key];
    });
  }

  async initSetting<T>(key: string, value: T): Promise<T> {
    return mutate((db) => {
      if (!(key in db.settings)) db.settings[key] = value;
      return db.settings[key] as T;
    });
  }

  // --- Avisos (Web Push)
  async listPushSubscriptions(staffId?: string): Promise<PushSubscriptionRecord[]> {
    const db = await load();
    return db.pushSubscriptions.filter((s) => !staffId || s.staffId === staffId);
  }

  async savePushSubscription(input: Omit<PushSubscriptionRecord, 'id' | 'createdAt'>): Promise<PushSubscriptionRecord> {
    return mutate((db) => {
      const existing = db.pushSubscriptions.find((s) => s.endpoint === input.endpoint);
      if (existing) {
        Object.assign(existing, input);
        return { ...existing };
      }
      const record: PushSubscriptionRecord = { id: randomUUID(), createdAt: now(), ...input };
      db.pushSubscriptions.push(record);
      return { ...record };
    });
  }

  async deletePushSubscription(endpoint: string, staffId?: string): Promise<boolean> {
    return mutate((db) => {
      const before = db.pushSubscriptions.length;
      db.pushSubscriptions = db.pushSubscriptions.filter((s) => !(s.endpoint === endpoint && (!staffId || s.staffId === staffId)));
      return db.pushSubscriptions.length < before;
    });
  }

  // --- Servicios
  async listServices(options: { includeInactive?: boolean } = {}): Promise<Service[]> {
    const db = await load();
    return db.services
      .filter((s) => options.includeInactive || s.isActive)
      .sort((a, b) => a.name.localeCompare(b.name, 'es'));
  }

  async getService(id: string): Promise<Service | null> {
    const db = await load();
    return db.services.find((s) => s.id === id) ?? null;
  }

  // --- Agenda
  async listAgenda(range: InstantRange): Promise<AgendaItem[]> {
    const db = await load();
    return db.appointments
      .filter((a) => Date.parse(a.startAt) >= Date.parse(range.from) && Date.parse(a.startAt) < Date.parse(range.to))
      .sort((a, b) => a.startAt.localeCompare(b.startAt))
      .map((row) => toAgenda(db, row));
  }

  async listPatientAppointments(patientId: string): Promise<AgendaItem[]> {
    const db = await load();
    return db.appointments
      .filter((a) => a.patientId === patientId)
      .sort((a, b) => b.startAt.localeCompare(a.startAt))
      .map((row) => toAgenda(db, row));
  }

  async getAppointment(id: string): Promise<AgendaItem | null> {
    const db = await load();
    const row = db.appointments.find((a) => a.id === id);
    return row ? toAgenda(db, row) : null;
  }

  async busyRanges(range: InstantRange, options: { excludeAppointmentId?: string } = {}) {
    const db = await load();
    const appointments = db.appointments
      .filter((a) => ACTIVE_STATUSES.includes(a.status) && a.id !== options.excludeAppointmentId && overlaps(a.startAt, a.endAt, range))
      .map((a) => ({ start: Date.parse(a.startAt), end: Date.parse(a.endAt), kind: 'cita' as const }));
    const blocks = db.blocks
      .filter((b) => overlaps(b.startAt, b.endAt, range))
      .map((b) => ({ start: Date.parse(b.startAt), end: Date.parse(b.endAt), kind: 'bloqueo' as const }));
    return [...appointments, ...blocks];
  }

  async countActiveFutureAppointments(patientId: string, nowIso: string): Promise<number> {
    const db = await load();
    return db.appointments.filter(
      (a) => a.patientId === patientId && ACTIVE_STATUSES.includes(a.status) && Date.parse(a.startAt) > Date.parse(nowIso)
    ).length;
  }

  createAppointment(input: NewAppointment): Promise<AgendaItem> {
    return mutate((db) => {
      // Igual que el índice único de la base real: dos citas activas no pueden empezar a la misma hora
      const start = Date.parse(input.startAt);
      if (db.appointments.some((a) => ACTIVE_STATUSES.includes(a.status) && Date.parse(a.startAt) === start)) {
        throw conflict('Ya hay otra cita a esa misma hora.', { slotTaken: true });
      }
      const row: AppointmentRow = {
        id: randomUUID(),
        ...input,
        startAt: new Date(input.startAt).toISOString(),
        endAt: new Date(input.endAt).toISOString(),
        createdAt: now(),
        updatedAt: now(),
      };
      db.appointments.push(row);
      return toAgenda(db, row);
    });
  }

  updateAppointment(id: string, patch: { status?: AgendaItem['status']; notes?: string | null }) {
    return mutate((db) => {
      const row = db.appointments.find((a) => a.id === id);
      if (!row) return null;
      if (patch.status && ACTIVE_STATUSES.includes(patch.status) && !ACTIVE_STATUSES.includes(row.status)) {
        const start = Date.parse(row.startAt);
        if (db.appointments.some((a) => a.id !== id && ACTIVE_STATUSES.includes(a.status) && Date.parse(a.startAt) === start)) {
          throw conflict('Ese horario ya está ocupado por otra cita.');
        }
      }
      if (patch.status) row.status = patch.status;
      if (patch.notes !== undefined) row.notes = patch.notes;
      row.updatedAt = now();
      return toAgenda(db, row);
    });
  }

  async listBlocks(range: InstantRange): Promise<Block[]> {
    const db = await load();
    return db.blocks.filter((b) => overlaps(b.startAt, b.endAt, range)).sort((a, b) => a.startAt.localeCompare(b.startAt));
  }

  createBlock(input: { startAt: string; endAt: string; reason: string | null }): Promise<Block> {
    return mutate((db) => {
      const block: Block = {
        id: randomUUID(),
        startAt: new Date(input.startAt).toISOString(),
        endAt: new Date(input.endAt).toISOString(),
        reason: input.reason,
      };
      db.blocks.push(block);
      return block;
    });
  }

  deleteBlock(id: string): Promise<boolean> {
    return mutate((db) => {
      const before = db.blocks.length;
      db.blocks = db.blocks.filter((b) => b.id !== id);
      return db.blocks.length < before;
    });
  }

  // --- Pacientes
  async listPatients(options: { q?: string; archived?: boolean; limit?: number }): Promise<PatientListItem[]> {
    const db = await load();
    const terms = normalize(options.q ?? '').split(/\s+/).filter(Boolean);
    return db.patients
      .filter((p) => (options.archived ? Boolean(p.archivedAt) : !p.archivedAt))
      .filter((p) => {
        if (terms.length === 0) return true;
        const haystack = normalize(`${p.firstName} ${p.lastName} ${p.cedula} ${p.phone}`);
        return terms.every((term) => haystack.includes(term));
      })
      .sort(byLastName)
      .slice(0, options.limit ?? 200)
      .map((p) => toListItem(db, p));
  }

  async countPatients(options: { createdFrom?: string } = {}): Promise<number> {
    const db = await load();
    return db.patients.filter(
      (p) => !p.archivedAt && (!options.createdFrom || Date.parse(p.createdAt) >= Date.parse(options.createdFrom))
    ).length;
  }

  async listPregnant(): Promise<PatientListItem[]> {
    const db = await load();
    return db.patients.filter((p) => p.pregnant && !p.archivedAt).map((p) => toListItem(db, p));
  }

  async getPatient(id: string): Promise<Patient | null> {
    const db = await load();
    return db.patients.find((p) => p.id === id) ?? null;
  }

  async findPatientByCedula(cedula: string): Promise<Patient | null> {
    const db = await load();
    return db.patients.find((p) => p.cedula === cedula) ?? null;
  }

  createPatient(input: PatientInput): Promise<Patient> {
    return mutate((db) => {
      const existing = db.patients.find((p) => p.cedula === input.cedula);
      if (existing) throw conflict('Ya existe una paciente con esa cédula.', { existingId: existing.id });
      const patient: Patient = { ...input, id: randomUUID(), archivedAt: null, createdAt: now(), updatedAt: now() };
      db.patients.push(patient);
      return patient;
    });
  }

  updatePatient(id: string, patch: { data?: PatientInput; archived?: boolean }): Promise<Patient | null> {
    return mutate((db) => {
      const index = db.patients.findIndex((p) => p.id === id);
      if (index === -1) return null;
      const current = db.patients[index];
      if (patch.data) {
        const duplicate = db.patients.find((p) => p.id !== id && p.cedula === patch.data!.cedula);
        if (duplicate) throw conflict('Ya existe otra paciente con esa cédula.', { existingId: duplicate.id });
      }
      const updated: Patient = {
        ...current,
        ...(patch.data ?? {}),
        archivedAt: patch.archived === undefined ? current.archivedAt : patch.archived ? now() : null,
        updatedAt: now(),
      };
      db.patients[index] = updated;
      return updated;
    });
  }

  async patientHasRecords(id: string): Promise<boolean> {
    const db = await load();
    return (
      db.appointments.some((a) => a.patientId === id) ||
      db.evolutions.some((e) => e.patientId === id) ||
      db.prescriptions.some((p) => p.patientId === id) ||
      db.charges.some((c) => c.patientId === id) ||
      db.attachments.some((a) => a.patientId === id)
    );
  }

  deletePatient(id: string): Promise<boolean> {
    return mutate((db) => {
      const before = db.patients.length;
      db.patients = db.patients.filter((p) => p.id !== id);
      return db.patients.length < before;
    });
  }

  // --- Evoluciones
  async listEvolutions(patientId: string): Promise<Evolution[]> {
    const db = await load();
    return db.evolutions.filter((e) => e.patientId === patientId).sort((a, b) => b.visitAt.localeCompare(a.visitAt));
  }

  async getEvolution(id: string): Promise<Evolution | null> {
    const db = await load();
    return db.evolutions.find((e) => e.id === id) ?? null;
  }

  createEvolution(patientId: string, input: EvolutionInput, createdBy: string | null): Promise<Evolution> {
    return mutate((db) => {
      const evolution: Evolution = {
        ...input,
        visitAt: new Date(input.visitAt).toISOString(),
        id: randomUUID(),
        patientId,
        createdBy,
        createdAt: now(),
        updatedAt: now(),
      };
      db.evolutions.push(evolution);
      return evolution;
    });
  }

  updateEvolution(id: string, input: EvolutionInput): Promise<Evolution | null> {
    return mutate((db) => {
      const index = db.evolutions.findIndex((e) => e.id === id);
      if (index === -1) return null;
      db.evolutions[index] = {
        ...db.evolutions[index],
        ...input,
        visitAt: new Date(input.visitAt).toISOString(),
        updatedAt: now(),
      };
      return db.evolutions[index];
    });
  }

  deleteEvolution(id: string): Promise<boolean> {
    return mutate((db) => {
      const before = db.evolutions.length;
      db.evolutions = db.evolutions.filter((e) => e.id !== id);
      // Igual que ON DELETE SET NULL: los archivos y recetas se conservan
      db.attachments.forEach((a) => a.evolutionId === id && (a.evolutionId = null));
      db.prescriptions.forEach((p) => p.evolutionId === id && (p.evolutionId = null));
      return db.evolutions.length < before;
    });
  }

  // --- Archivos clínicos
  async listAttachments(patientId: string): Promise<Attachment[]> {
    const db = await load();
    return db.attachments.filter((a) => a.patientId === patientId).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  async getAttachment(id: string): Promise<Attachment | null> {
    const db = await load();
    return db.attachments.find((a) => a.id === id) ?? null;
  }

  async createAttachment(meta: NewAttachment, bytes: Uint8Array): Promise<Attachment> {
    const id = randomUUID();
    const storagePath = `${meta.patientId}/${id}-${safeName(meta.fileName)}`;
    await writeFileAtomic(path.join(FILES_DIR, 'clinical', storagePath), bytes);
    return mutate((db) => {
      const attachment: Attachment = { ...meta, id, sizeBytes: bytes.byteLength, storagePath, createdAt: now() };
      db.attachments.push(attachment);
      return attachment;
    });
  }

  async readAttachment(attachment: Attachment): Promise<StoredFile> {
    const file = path.join(FILES_DIR, 'clinical', attachment.storagePath);
    if (!file.startsWith(path.join(FILES_DIR, 'clinical'))) return {};
    return { bytes: new Uint8Array(await fs.readFile(file)), contentType: attachment.mimeType };
  }

  async deleteAttachment(id: string): Promise<boolean> {
    const removed = await mutate((db) => {
      const attachment = db.attachments.find((a) => a.id === id) ?? null;
      db.attachments = db.attachments.filter((a) => a.id !== id);
      return attachment;
    });
    if (removed) await fs.rm(path.join(FILES_DIR, 'clinical', removed.storagePath), { force: true });
    return Boolean(removed);
  }

  // --- Recetas
  async listPrescriptions(options: { patientId?: string; limit?: number }): Promise<Prescription[]> {
    const db = await load();
    return db.prescriptions
      .filter((p) => !options.patientId || p.patientId === options.patientId)
      .sort((a, b) => b.issuedAt.localeCompare(a.issuedAt) || b.folio - a.folio)
      .slice(0, options.limit ?? 50)
      .map((row) => toPrescription(db, row));
  }

  async countPrescriptions(range?: InstantRange): Promise<number> {
    const db = await load();
    return db.prescriptions.filter(
      (p) => !range || (Date.parse(p.issuedAt) >= Date.parse(range.from) && Date.parse(p.issuedAt) < Date.parse(range.to))
    ).length;
  }

  async getPrescription(id: string): Promise<Prescription | null> {
    const db = await load();
    const row = db.prescriptions.find((p) => p.id === id);
    return row ? toPrescription(db, row) : null;
  }

  createPrescription(input: PrescriptionInput, createdBy: string | null): Promise<Prescription> {
    return mutate((db) => {
      db.counters.prescription += 1;
      const row: PrescriptionRow = {
        ...input,
        id: randomUUID(),
        folio: db.counters.prescription,
        issuedAt: now(),
        createdBy,
        createdAt: now(),
      };
      db.prescriptions.push(row);
      return toPrescription(db, row);
    });
  }

  deletePrescription(id: string): Promise<boolean> {
    return mutate((db) => {
      const before = db.prescriptions.length;
      db.prescriptions = db.prescriptions.filter((p) => p.id !== id);
      return db.prescriptions.length < before;
    });
  }

  async listTemplates(): Promise<PrescriptionTemplate[]> {
    const db = await load();
    return [...db.templates].sort((a, b) => a.name.localeCompare(b.name, 'es'));
  }

  createTemplate(input: TemplateInput): Promise<PrescriptionTemplate> {
    return mutate((db) => {
      const template: PrescriptionTemplate = { ...input, id: randomUUID(), createdAt: now() };
      db.templates.push(template);
      return template;
    });
  }

  deleteTemplate(id: string): Promise<boolean> {
    return mutate((db) => {
      const before = db.templates.length;
      db.templates = db.templates.filter((t) => t.id !== id);
      return db.templates.length < before;
    });
  }

  // --- Cobros
  async listCharges(options: { from?: string; to?: string; patientId?: string }): Promise<Charge[]> {
    const db = await load();
    return db.charges
      .filter(
        (c) =>
          (!options.from || c.chargedOn >= options.from) &&
          (!options.to || c.chargedOn <= options.to) &&
          (!options.patientId || c.patientId === options.patientId)
      )
      .sort((a, b) => b.chargedOn.localeCompare(a.chargedOn) || b.folio - a.folio)
      .map((row) => toCharge(db, row));
  }

  async getCharge(id: string): Promise<Charge | null> {
    const db = await load();
    const row = db.charges.find((c) => c.id === id);
    return row ? toCharge(db, row) : null;
  }

  createCharge(input: ChargeInput): Promise<Charge> {
    return mutate((db) => {
      db.counters.charge += 1;
      const row: ChargeRow = {
        ...input,
        id: randomUUID(),
        folio: db.counters.charge,
        paidAt: input.status === 'PAGADO' ? now() : null,
        invoiceStatus: 'SIN_FACTURA',
        sriAccessKey: null,
        sriAuthorization: null,
        createdAt: now(),
        updatedAt: now(),
      };
      db.charges.push(row);
      return toCharge(db, row);
    });
  }

  updateCharge(id: string, patch: ChargePatch): Promise<Charge | null> {
    return mutate((db) => {
      const row = db.charges.find((c) => c.id === id);
      if (!row) return null;
      const wasPaid = row.status === 'PAGADO';
      Object.assign(row, patch, { updatedAt: now() });
      if (row.status === 'PAGADO' && !wasPaid) row.paidAt = now();
      if (row.status === 'PENDIENTE') row.paidAt = null;
      return toCharge(db, row);
    });
  }

  deleteCharge(id: string): Promise<boolean> {
    return mutate((db) => {
      const before = db.charges.length;
      db.charges = db.charges.filter((c) => c.id !== id);
      return db.charges.length < before;
    });
  }

  // --- Autocompletado
  async listTextSamples(): Promise<TextSamples> {
    const db = await load();
    return {
      patients: [...db.patients].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)),
      evolutions: [...db.evolutions].sort((a, b) => b.visitAt.localeCompare(a.visitAt)),
      prescriptions: [...db.prescriptions].sort((a, b) => b.issuedAt.localeCompare(a.issuedAt)),
    };
  }

  // --- Publicaciones
  async listPosts(limit: number): Promise<Post[]> {
    const db = await load();
    return [...db.posts].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, limit);
  }

  async createPost(input: NewPost): Promise<Post> {
    const fileName = `${randomUUID()}.${input.extension}`;
    await writeFileAtomic(path.join(FILES_DIR, 'posts', fileName), input.bytes);
    return mutate((db) => {
      const post: Post = {
        id: randomUUID(),
        imageUrl: `/api/posts/image/${fileName}`,
        imagePath: fileName,
        caption: input.caption,
        linkUrl: input.linkUrl,
        network: input.network,
        createdAt: now(),
      };
      db.posts.push(post);
      return post;
    });
  }

  async deletePost(id: string): Promise<boolean> {
    const removed = await mutate((db) => {
      const post = db.posts.find((p) => p.id === id) ?? null;
      db.posts = db.posts.filter((p) => p.id !== id);
      return post;
    });
    if (removed) await fs.rm(path.join(FILES_DIR, 'posts', path.basename(removed.imagePath)), { force: true });
    return Boolean(removed);
  }

  async readPostImage(fileName: string): Promise<StoredFile | null> {
    const name = path.basename(fileName);
    const file = path.join(FILES_DIR, 'posts', name);
    if (!existsSync(file)) return null;
    const ext = path.extname(name).toLowerCase();
    const contentType = ext === '.png' ? 'image/png' : ext === '.webp' ? 'image/webp' : 'image/jpeg';
    return { bytes: new Uint8Array(await fs.readFile(file)), contentType };
  }
}
