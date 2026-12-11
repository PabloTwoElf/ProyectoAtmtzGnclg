'use client';

import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Archive,
  ArchiveRestore,
  ArrowLeft,
  Baby,
  CalendarDays,
  CalendarPlus,
  ClipboardList,
  Download,
  FileImage,
  FileText,
  FolderOpen,
  HeartPulse,
  MessageCircle,
  Pencil,
  Pill,
  Printer,
  Receipt,
  Send,
  Stethoscope,
  Trash2,
  TriangleAlert,
  Upload,
} from 'lucide-react';
import { api, useApi } from '@/components/admin/api';
import { StatusBadge } from '@/components/admin/appointment-ui';
import { NewAppointmentModal, type NewAppointmentDefaults } from '@/components/admin/agenda/NewAppointmentModal';
import { prepareUpload, uploadError } from '@/components/admin/files';
import { EvolutionModal } from '@/components/admin/patients/EvolutionModal';
import { PatientFormModal } from '@/components/admin/patients/PatientFormModal';
import { useSesion } from '@/components/admin/sesion';
import { prescriptionFileName, prescriptionPdf, sharePdf } from '@/components/admin/pdf';
import {
  Badge,
  Button,
  ButtonLink,
  Card,
  EmptyState,
  Input,
  LoadingBlock,
  Notice,
  Select,
  Tabs,
  buttonClass,
  cx,
  useToast,
} from '@/components/admin/ui';
import { ageFrom, bmi, obstetricFormula, pregnancyStatus } from '@/lib/medical/obstetrics';
import { tieneDato } from '@/lib/medical/autocompletar';
import { folio, formatBytes, formatDateShort, formatDateTime, formatUsd, initials } from '@/lib/medical/format';
import { waLink } from '@/lib/medical/whatsapp';
import { clinicDateOf, todayInClinic } from '@/lib/schedule';
import {
  ATTACHMENT_KIND_LABEL,
  PAYMENT_METHOD_LABEL,
  type AgendaItem,
  type Attachment,
  type AttachmentKind,
  type Charge,
  type Evolution,
  type Patient,
  type Prescription,
} from '@/lib/medical/types';
import { downloadBlob } from '@/components/admin/files';

interface Detail {
  patient: Patient;
  evolutions: Evolution[];
  attachments: Attachment[];
  prescriptions: Prescription[];
  charges: Charge[];
  appointments: AgendaItem[];
}

type Tab = 'resumen' | 'consultas' | 'archivos' | 'recetas' | 'cobros' | 'citas';
const CLINICAL_TABS: Tab[] = ['consultas', 'archivos', 'recetas'];

export default function PatientPage({ params }: { params: { id: string } }) {
  const router = useRouter();
  const toast = useToast();
  const { data, error, loading, reload } = useApi<Detail>(`/api/admin/patients/${params.id}`);
  // La asistente ve la ficha, los cobros y las citas, pero no las consultas, los archivos ni las recetas
  const clinica = useSesion().puede('clinica');
  const [tab, setTab] = useState<Tab>('resumen');
  const [editing, setEditing] = useState(false);
  const [evolutionModal, setEvolutionModal] = useState<{ evolution: Evolution | null; appointmentId: string | null } | null>(null);
  const [appointmentDefaults, setAppointmentDefaults] = useState<NewAppointmentDefaults | null>(null);

  // ?evolucion=1&cita=… abre "Nueva consulta" (desde la agenda)
  useEffect(() => {
    const search = new URLSearchParams(window.location.search);
    if (search.get('evolucion') === '1' && clinica) {
      setEvolutionModal({ evolution: null, appointmentId: search.get('cita') });
      setTab('consultas');
      window.history.replaceState(null, '', window.location.pathname);
    }
    const t = search.get('tab') as Tab | null;
    if (t && (clinica || !CLINICAL_TABS.includes(t))) setTab(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (error) {
    return (
      <div className="space-y-4">
        <BackLink />
        <Notice tone="error">{error}</Notice>
      </div>
    );
  }
  if (loading && !data) return <LoadingBlock />;
  if (!data) return null;

  const { patient } = data;
  const today = todayInClinic();
  const name = `${patient.firstName} ${patient.lastName}`;
  const age = ageFrom(patient.birthDate, today);
  const pregnancy = pregnancyStatus(patient, today);
  const chat = waLink(patient.phone, `Hola ${patient.firstName}, le saluda el consultorio del Dr. Álex Criollo.`);
  const hasRecords = data.evolutions.length + data.attachments.length + data.prescriptions.length + data.charges.length + data.appointments.length > 0;

  async function setArchived(archived: boolean) {
    try {
      await api(`/api/admin/patients/${patient.id}`, { method: 'PATCH', body: { archived } });
      toast(archived ? 'Ficha archivada' : 'Ficha restaurada');
      reload();
    } catch (err) {
      toast((err as Error).message, 'error');
    }
  }

  async function remove() {
    if (!window.confirm(`¿Eliminar la ficha de ${name}? Esta acción no se puede deshacer.`)) return;
    try {
      await api(`/api/admin/patients/${patient.id}`, { method: 'DELETE' });
      toast('Ficha eliminada');
      router.push('/admin/pacientes');
    } catch (err) {
      toast((err as Error).message, 'error');
    }
  }

  return (
    <>
      <BackLink />

      {/* Encabezado de la ficha */}
      <Card className="mb-4">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-start">
          <div className="flex min-w-0 flex-1 items-start gap-4">
            <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-brand-500 to-sea-500 text-lg font-bold text-white">
              {initials(name)}
            </span>
            <div className="min-w-0">
              <h1 className="text-xl font-semibold tracking-tight text-slate-900 dark:text-white sm:text-2xl">{name}</h1>
              <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">
                {patient.idType === 'CEDULA' ? 'CI' : 'Pasaporte'} {patient.cedula}
                {age !== null && ` · ${age} años`}
                {patient.bloodType && ` · ${patient.bloodType}`} · {obstetricFormula(patient)}
              </p>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {pregnancy && (
                  <Badge tone="pink" icon={Baby}>
                    {pregnancy.weeks} sem {pregnancy.days} d · FPP {formatDateShort(pregnancy.fpp)}
                  </Badge>
                )}
                {tieneDato(patient.allergies) && (
                  <Badge tone="red" icon={TriangleAlert}>
                    Alergia: {patient.allergies}
                  </Badge>
                )}
                {patient.archivedAt && <Badge>Archivada</Badge>}
              </div>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            {chat && (
              <a href={chat} target="_blank" rel="noopener noreferrer" className={buttonClass('whatsapp', 'md')}>
                <MessageCircle className="h-4 w-4" aria-hidden /> WhatsApp
              </a>
            )}
            <Button variant="outline" icon={Pencil} onClick={() => setEditing(true)}>
              Editar ficha
            </Button>
            {clinica && (
              <Button icon={Stethoscope} onClick={() => setEvolutionModal({ evolution: null, appointmentId: null })}>
                Nueva consulta
              </Button>
            )}
          </div>
        </div>
        <div className="mt-4 flex flex-wrap gap-2 border-t border-slate-100 pt-4 dark:border-slate-800">
          <Button
            variant="secondary"
            size="sm"
            icon={CalendarPlus}
            onClick={() => setAppointmentDefaults({ patient: { id: patient.id, name, cedula: patient.cedula, phone: patient.phone } })}
          >
            Agendar cita
          </Button>
          {clinica && (
            <ButtonLink href={`/admin/recetas?paciente=${patient.id}`} variant="secondary" size="sm" icon={Pill}>
              Nueva receta
            </ButtonLink>
          )}
          <ButtonLink href={`/admin/facturacion?paciente=${patient.id}`} variant="secondary" size="sm" icon={Receipt}>
            Registrar cobro
          </ButtonLink>
          <span className="flex-1" />
          {patient.archivedAt ? (
            <Button variant="ghost" size="sm" icon={ArchiveRestore} onClick={() => setArchived(false)}>
              Restaurar
            </Button>
          ) : (
            <Button variant="ghost" size="sm" icon={Archive} onClick={() => setArchived(true)}>
              Archivar
            </Button>
          )}
          {!hasRecords && (
            <Button variant="ghost" size="sm" icon={Trash2} className="text-red-600 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-500/10" onClick={remove}>
              Eliminar
            </Button>
          )}
        </div>
      </Card>

      <Tabs
        value={tab}
        onChange={setTab}
        className="mb-4"
        tabs={[
          { id: 'resumen' as Tab, label: 'Resumen', icon: ClipboardList },
          { id: 'consultas' as Tab, label: 'Consultas', icon: Stethoscope, count: data.evolutions.length },
          { id: 'archivos' as Tab, label: 'Archivos', icon: FolderOpen, count: data.attachments.length },
          { id: 'recetas' as Tab, label: 'Recetas', icon: Pill, count: data.prescriptions.length },
          { id: 'cobros' as Tab, label: 'Cobros', icon: Receipt, count: data.charges.length },
          { id: 'citas' as Tab, label: 'Citas', icon: CalendarDays, count: data.appointments.length },
        ].filter((t) => clinica || !CLINICAL_TABS.includes(t.id))}
      />

      {tab === 'resumen' && <Summary data={data} />}
      {tab === 'consultas' && clinica && (
        <Evolutions
          data={data}
          onNew={() => setEvolutionModal({ evolution: null, appointmentId: null })}
          onEdit={(evolution) => setEvolutionModal({ evolution, appointmentId: evolution.appointmentId })}
          onChanged={reload}
        />
      )}
      {tab === 'archivos' && clinica && <Files data={data} onChanged={reload} />}
      {tab === 'recetas' && clinica && <Prescriptions data={data} />}
      {tab === 'cobros' && <Charges data={data} />}
      {tab === 'citas' && <Appointments data={data} />}

      <PatientFormModal
        open={editing}
        patient={patient}
        onClose={() => setEditing(false)}
        onSaved={() => {
          setEditing(false);
          reload();
        }}
      />
      <EvolutionModal
        open={evolutionModal !== null}
        patient={patient}
        evolution={evolutionModal?.evolution}
        appointmentId={evolutionModal?.appointmentId}
        onClose={() => setEvolutionModal(null)}
        onSaved={() => {
          setEvolutionModal(null);
          setTab('consultas');
          reload();
        }}
      />
      <NewAppointmentModal
        open={appointmentDefaults !== null}
        defaults={appointmentDefaults ?? undefined}
        onClose={() => setAppointmentDefaults(null)}
        onCreated={() => {
          setAppointmentDefaults(null);
          setTab('citas');
          reload();
        }}
      />
    </>
  );
}

function BackLink() {
  return (
    <Link href="/admin/pacientes" className="mb-3 inline-flex items-center gap-1.5 text-sm font-medium text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200">
      <ArrowLeft className="h-4 w-4" aria-hidden /> Pacientes
    </Link>
  );
}

function Item({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs font-medium text-slate-500 dark:text-slate-400">{label}</dt>
      <dd className="mt-0.5 whitespace-pre-line break-words text-sm text-slate-800 dark:text-slate-100">{children || '—'}</dd>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Resumen
// ---------------------------------------------------------------------------

function Summary({ data }: { data: Detail }) {
  const { patient } = data;
  const today = todayInClinic();
  const pregnancy = pregnancyStatus(patient, today);
  const last = data.evolutions[0];

  return (
    <div className="grid gap-4 lg:grid-cols-3">
      <div className="space-y-4 lg:col-span-2">
        {pregnancy && (
          <Card title="Embarazo en curso" subtitle={`Calculado por ${pregnancy.source === 'ECO' ? 'ecografía (FPP corregida)' : 'FUM (regla de Naegele)'}`}>
            <div className="grid gap-4 sm:grid-cols-4">
              <div>
                <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Edad gestacional</p>
                <p className="text-2xl font-semibold text-slate-900 dark:text-white">
                  {pregnancy.weeks}
                  <span className="text-base font-medium text-slate-500"> sem </span>
                  {pregnancy.days}
                  <span className="text-base font-medium text-slate-500"> d</span>
                </p>
              </div>
              <div>
                <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Fecha probable de parto</p>
                <p className="text-lg font-semibold text-slate-900 dark:text-white">{formatDateShort(pregnancy.fpp)}</p>
              </div>
              <div>
                <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Trimestre</p>
                <p className="text-lg font-semibold text-slate-900 dark:text-white">{pregnancy.trimester}.º</p>
              </div>
              <div>
                <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Faltan</p>
                <p className="text-lg font-semibold text-slate-900 dark:text-white">
                  {pregnancy.daysToDue >= 0 ? `${pregnancy.daysToDue} días` : `${-pregnancy.daysToDue} días pasada`}
                </p>
              </div>
            </div>
            <div className="mt-4">
              <div className="h-2.5 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800" role="progressbar" aria-valuemin={0} aria-valuemax={40} aria-valuenow={pregnancy.weeks} aria-label="Semanas de gestación">
                <div className="h-full rounded-full bg-gradient-to-r from-blush-400 to-brand-500" style={{ width: `${Math.min(100, (pregnancy.totalDays / 280) * 100)}%` }} />
              </div>
              <div className="mt-1 flex justify-between text-[11px] text-slate-400">
                <span>0</span>
                <span>14 sem</span>
                <span>28 sem</span>
                <span>40 sem</span>
              </div>
            </div>
          </Card>
        )}

        <Card title="Antecedentes">
          <dl className="grid gap-4 sm:grid-cols-2">
            <Item label="Personales">{patient.personalHistory}</Item>
            <Item label="Quirúrgicos">{patient.surgicalHistory}</Item>
            <Item label="Familiares">{patient.familyHistory}</Item>
            <Item label="Alergias">{patient.allergies}</Item>
          </dl>
        </Card>

        <Card title="Gineco-obstétricos" subtitle={obstetricFormula(patient)}>
          <dl className="grid gap-4 sm:grid-cols-3">
            <Item label="Menarquia">{patient.menarche ? `${patient.menarche} años` : ''}</Item>
            <Item label="Ciclos">{patient.cycles}</Item>
            <Item label="Anticoncepción">{patient.contraception}</Item>
            <Item label="FUM">{patient.fum ? formatDateShort(patient.fum) : ''}</Item>
            <Item label="FPP por ecografía">{patient.fppUltrasound ? formatDateShort(patient.fppUltrasound) : ''}</Item>
            <Item label="Último Papanicolaou">{patient.lastPap ? formatDateShort(patient.lastPap) : ''}</Item>
          </dl>
        </Card>
      </div>

      <div className="space-y-4">
        <Card title="Contacto">
          <dl className="space-y-3">
            <Item label="WhatsApp">{patient.phone}</Item>
            <Item label="Correo">{patient.email}</Item>
            <Item label="Dirección">{patient.address}</Item>
            <Item label="Nacimiento">{patient.birthDate ? formatDateShort(patient.birthDate) : ''}</Item>
            <Item label="Registrada">{formatDateShort(patient.createdAt)}</Item>
          </dl>
        </Card>
        <Card title="Última consulta">
          {last ? (
            <div className="space-y-1.5 text-sm">
              <p className="font-medium text-slate-900 dark:text-white">{formatDateTime(last.visitAt)}</p>
              <p className="text-slate-600 dark:text-slate-300">{last.reason}</p>
              {last.diagnoses.map((d, i) => (
                <p key={i} className="text-xs text-slate-500 dark:text-slate-400">
                  {d.code && <span className="font-mono font-semibold">{d.code} </span>}
                  {d.description}
                </p>
              ))}
            </div>
          ) : (
            <p className="text-sm text-slate-500 dark:text-slate-400">Sin consultas registradas.</p>
          )}
        </Card>
        {patient.notes && (
          <Card title="Notas">
            <p className="whitespace-pre-line text-sm text-slate-700 dark:text-slate-200">{patient.notes}</p>
          </Card>
        )}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Consultas (evoluciones)
// ---------------------------------------------------------------------------

const VITAL_LABELS: Array<[keyof Evolution['vitals'], string, string]> = [
  ['heartRate', 'FC', 'lpm'],
  ['respRate', 'FR', 'rpm'],
  ['temperature', 'T°', '°C'],
  ['spo2', 'SpO₂', '%'],
  ['weight', 'Peso', 'kg'],
  ['height', 'Talla', 'cm'],
  ['fetalHeartRate', 'FCF', 'lpm'],
  ['fundalHeight', 'AU', 'cm'],
];

function Evolutions({
  data,
  onNew,
  onEdit,
  onChanged,
}: {
  data: Detail;
  onNew: () => void;
  onEdit: (evolution: Evolution) => void;
  onChanged: () => void;
}) {
  const toast = useToast();
  const filesByEvolution = useMemo(() => {
    const map = new Map<string, Attachment[]>();
    for (const a of data.attachments) if (a.evolutionId) map.set(a.evolutionId, [...(map.get(a.evolutionId) ?? []), a]);
    return map;
  }, [data.attachments]);

  async function remove(evolution: Evolution) {
    if (!window.confirm('¿Eliminar esta consulta? Sus archivos se conservan en la pestaña Archivos.')) return;
    try {
      await api(`/api/admin/evolutions/${evolution.id}`, { method: 'DELETE' });
      toast('Consulta eliminada');
      onChanged();
    } catch (err) {
      toast((err as Error).message, 'error');
    }
  }

  if (data.evolutions.length === 0) {
    return (
      <Card>
        <EmptyState
          icon={Stethoscope}
          title="Sin consultas registradas"
          text="Registra la evolución de cada visita: motivo, signos vitales, examen, diagnóstico y plan."
          action={
            <Button icon={Stethoscope} onClick={onNew}>
              Nueva consulta
            </Button>
          }
        />
      </Card>
    );
  }

  return (
    <ol className="relative space-y-4 border-l-2 border-brand-100 pl-5 dark:border-slate-800 sm:pl-6">
      {data.evolutions.map((e) => {
        const v = e.vitals ?? {};
        const pregnancy = pregnancyStatus(data.patient, clinicDateOf(e.visitAt));
        const imc = bmi(v.weight, v.height);
        const files = filesByEvolution.get(e.id) ?? [];
        return (
          <li key={e.id} className="relative">
            <span className="absolute -left-[29px] top-5 h-3.5 w-3.5 rounded-full border-2 border-white bg-brand-500 dark:border-slate-950 sm:-left-[33px]" aria-hidden />
            <Card
              title={e.reason}
              subtitle={`${formatDateTime(e.visitAt)}${pregnancy && data.patient.pregnant ? ` · ${pregnancy.weeks} sem ${pregnancy.days} d` : ''}`}
              actions={
                <>
                  <Button variant="ghost" size="icon" onClick={() => onEdit(e)} aria-label="Editar consulta" title="Editar">
                    <Pencil className="h-4 w-4" />
                  </Button>
                  <Button variant="ghost" size="icon" onClick={() => remove(e)} aria-label="Eliminar consulta" title="Eliminar" className="hover:text-red-600">
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </>
              }
            >
              <div className="space-y-3 text-sm">
                {(v.systolic || VITAL_LABELS.some(([k]) => v[k])) && (
                  <div className="flex flex-wrap gap-1.5">
                    {v.systolic && v.diastolic && (
                      <span className="rounded-lg bg-slate-100 px-2 py-1 text-xs dark:bg-slate-800">
                        <HeartPulse className="mr-1 inline h-3 w-3 text-red-500" aria-hidden />
                        PA <strong>{v.systolic}/{v.diastolic}</strong> mmHg
                      </span>
                    )}
                    {VITAL_LABELS.filter(([k]) => v[k]).map(([k, label, unit]) => (
                      <span key={k} className="rounded-lg bg-slate-100 px-2 py-1 text-xs dark:bg-slate-800">
                        {label} <strong>{v[k]}</strong> {unit}
                      </span>
                    ))}
                    {imc && (
                      <span className="rounded-lg bg-slate-100 px-2 py-1 text-xs dark:bg-slate-800">
                        IMC <strong>{imc}</strong>
                      </span>
                    )}
                  </div>
                )}
                {e.physicalExam && (
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">Examen físico</p>
                    <p className="mt-0.5 whitespace-pre-line text-slate-700 dark:text-slate-200">{e.physicalExam}</p>
                  </div>
                )}
                {e.diagnoses.length > 0 && (
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">Diagnóstico</p>
                    <ul className="mt-1 space-y-0.5">
                      {e.diagnoses.map((d, i) => (
                        <li key={i} className="text-slate-700 dark:text-slate-200">
                          {d.code && <span className="mr-1.5 rounded bg-brand-50 px-1.5 py-0.5 font-mono text-xs font-semibold text-brand-700 dark:bg-brand-500/15 dark:text-brand-200">{d.code}</span>}
                          {d.description}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
                {e.plan && (
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">Plan</p>
                    <p className="mt-0.5 whitespace-pre-line text-slate-700 dark:text-slate-200">{e.plan}</p>
                  </div>
                )}
                {files.length > 0 && (
                  <div className="flex flex-wrap gap-2 pt-1">
                    {files.map((f) => (
                      <a
                        key={f.id}
                        href={`/api/admin/attachments/${f.id}`}
                        target="_blank"
                        rel="noopener"
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:border-brand-300 hover:text-brand-700 dark:border-slate-700 dark:text-slate-200"
                      >
                        {f.mimeType === 'application/pdf' ? <FileText className="h-3.5 w-3.5" /> : <FileImage className="h-3.5 w-3.5" />}
                        {ATTACHMENT_KIND_LABEL[f.kind]}: {f.fileName}
                      </a>
                    ))}
                  </div>
                )}
              </div>
            </Card>
          </li>
        );
      })}
    </ol>
  );
}

// ---------------------------------------------------------------------------
// Archivos (ecografías y exámenes)
// ---------------------------------------------------------------------------

function Files({ data, onChanged }: { data: Detail; onChanged: () => void }) {
  const toast = useToast();
  const input = useRef<HTMLInputElement>(null);
  const [kind, setKind] = useState<AttachmentKind>('ECOGRAFIA');
  const [description, setDescription] = useState('');
  const [uploading, setUploading] = useState(false);

  async function upload(list: FileList | null) {
    if (!list?.length) return;
    setUploading(true);
    let ok = 0;
    for (const original of Array.from(list).slice(0, 10)) {
      const file = await prepareUpload(original);
      const problem = uploadError(file);
      if (problem) {
        toast(problem, 'error');
        continue;
      }
      const form = new FormData();
      form.append('file', file);
      form.append('kind', kind);
      if (description) form.append('description', description);
      try {
        await api(`/api/admin/patients/${data.patient.id}/attachments`, { form });
        ok++;
      } catch (err) {
        toast((err as Error).message, 'error');
      }
    }
    setUploading(false);
    if (ok) {
      toast(ok === 1 ? 'Archivo subido' : `${ok} archivos subidos`);
      setDescription('');
      onChanged();
    }
  }

  async function remove(a: Attachment) {
    if (!window.confirm(`¿Eliminar "${a.fileName}"?`)) return;
    try {
      await api(`/api/admin/attachments/${a.id}`, { method: 'DELETE' });
      toast('Archivo eliminado');
      onChanged();
    } catch (err) {
      toast((err as Error).message, 'error');
    }
  }

  return (
    <div className="space-y-4">
      <Card title="Subir archivos" subtitle="Ecografías, resultados de laboratorio o informes. JPG, PNG o PDF hasta 4 MB.">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
          <label className="block sm:w-44">
            <span className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-300">Tipo</span>
            <Select value={kind} onChange={(e) => setKind(e.target.value as AttachmentKind)}>
              {Object.entries(ATTACHMENT_KIND_LABEL).map(([k, label]) => (
                <option key={k} value={k}>
                  {label}
                </option>
              ))}
            </Select>
          </label>
          <label className="block flex-1">
            <span className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-300">Descripción (opcional)</span>
            <Input value={description} onChange={(e) => setDescription(e.target.value)} maxLength={300} placeholder="Ej.: eco morfológica 22 semanas" />
          </label>
          <Button icon={Upload} loading={uploading} onClick={() => input.current?.click()}>
            Elegir archivos
          </Button>
          <input
            ref={input}
            type="file"
            multiple
            accept="image/jpeg,image/png,image/webp,application/pdf"
            className="hidden"
            onChange={(e) => {
              upload(e.target.files);
              e.target.value = '';
            }}
          />
        </div>
      </Card>

      {data.attachments.length === 0 ? (
        <Card>
          <EmptyState icon={FolderOpen} title="Sin archivos" text="Las ecografías y exámenes que subas quedan guardados de forma privada." />
        </Card>
      ) : (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
          {data.attachments.map((a) => {
            const isImage = a.mimeType.startsWith('image/');
            return (
              <div key={a.id} className="group overflow-hidden rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
                <a href={`/api/admin/attachments/${a.id}`} target="_blank" rel="noopener" className="block aspect-[4/3] bg-slate-100 dark:bg-slate-800">
                  {isImage ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={`/api/admin/attachments/${a.id}`} alt={a.description ?? a.fileName} loading="lazy" className="h-full w-full object-cover" />
                  ) : (
                    <span className="flex h-full flex-col items-center justify-center gap-1 text-slate-400">
                      <FileText className="h-10 w-10" aria-hidden />
                      <span className="text-xs font-semibold">PDF</span>
                    </span>
                  )}
                </a>
                <div className="p-3">
                  <div className="flex items-center gap-1.5">
                    <Badge tone={a.kind === 'ECOGRAFIA' ? 'purple' : a.kind === 'EXAMEN' ? 'teal' : 'gray'}>{ATTACHMENT_KIND_LABEL[a.kind]}</Badge>
                    <span className="text-[11px] text-slate-400">{formatBytes(a.sizeBytes)}</span>
                  </div>
                  <p className="mt-1.5 truncate text-sm font-medium text-slate-800 dark:text-slate-100" title={a.fileName}>
                    {a.description || a.fileName}
                  </p>
                  <div className="mt-2 flex items-center justify-between">
                    <span className="text-xs text-slate-500 dark:text-slate-400">{formatDateShort(a.createdAt)}</span>
                    <span className="flex gap-1">
                      <a href={`/api/admin/attachments/${a.id}?descargar=1`} className="rounded p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200" aria-label={`Descargar ${a.fileName}`} title="Descargar">
                        <Download className="h-4 w-4" />
                      </a>
                      <button type="button" onClick={() => remove(a)} className="rounded p-1 text-slate-400 hover:text-red-600" aria-label={`Eliminar ${a.fileName}`} title="Eliminar">
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Recetas, cobros y citas
// ---------------------------------------------------------------------------

function Prescriptions({ data }: { data: Detail }) {
  const toast = useToast();
  const [busy, setBusy] = useState<string | null>(null);

  async function download(rx: Prescription) {
    setBusy(rx.id);
    try {
      downloadBlob(await prescriptionPdf(rx), prescriptionFileName(rx));
    } catch {
      toast('No se pudo generar el PDF', 'error');
    } finally {
      setBusy(null);
    }
  }

  async function share(rx: Prescription) {
    setBusy(`share-${rx.id}`);
    try {
      const blob = await prescriptionPdf(rx);
      await sharePdf(blob, prescriptionFileName(rx), data.patient.phone, `Hola ${data.patient.firstName}, le envío su receta médica (${folio('R', rx.folio)}) del Dr. Álex Criollo.`);
    } catch {
      toast('No se pudo compartir la receta', 'error');
    } finally {
      setBusy(null);
    }
  }

  if (data.prescriptions.length === 0) {
    return (
      <Card>
        <EmptyState
          icon={Pill}
          title="Sin recetas"
          action={
            <ButtonLink href={`/admin/recetas?paciente=${data.patient.id}`} icon={Pill}>
              Nueva receta
            </ButtonLink>
          }
        />
      </Card>
    );
  }
  return (
    <Card padded={false}>
      <ul className="divide-y divide-slate-100 dark:divide-slate-800">
        {data.prescriptions.map((rx) => (
          <li key={rx.id} className="flex flex-wrap items-center gap-3 px-4 py-3 sm:px-5">
            <div className="min-w-0 flex-1">
              <p className="font-semibold text-slate-800 dark:text-slate-100">
                {folio('R', rx.folio)} · <span className="font-normal text-slate-500 dark:text-slate-400">{formatDateShort(rx.issuedAt)}</span>
              </p>
              <p className="truncate text-sm text-slate-600 dark:text-slate-300">{rx.items.map((i) => i.medication).join(' · ')}</p>
              {rx.diagnosis && <p className="truncate text-xs text-slate-500 dark:text-slate-400">{rx.diagnosis}</p>}
            </div>
            <div className="flex flex-wrap gap-2">
              <ButtonLink href={`/admin/recetas/hoja?id=${rx.id}`} variant="outline" size="sm" icon={Printer}>
                Imprimir
              </ButtonLink>
              <Button variant="outline" size="sm" icon={Download} loading={busy === rx.id} onClick={() => download(rx)}>
                PDF
              </Button>
              <Button variant="whatsapp" size="sm" icon={Send} loading={busy === `share-${rx.id}`} onClick={() => share(rx)}>
                Enviar
              </Button>
            </div>
          </li>
        ))}
      </ul>
    </Card>
  );
}

function Charges({ data }: { data: Detail }) {
  const total = data.charges.filter((c) => c.status === 'PAGADO').reduce((sum, c) => sum + c.amount, 0);
  const pending = data.charges.filter((c) => c.status === 'PENDIENTE').reduce((sum, c) => sum + c.amount, 0);
  if (data.charges.length === 0) {
    return (
      <Card>
        <EmptyState
          icon={Receipt}
          title="Sin cobros"
          action={
            <ButtonLink href={`/admin/facturacion?paciente=${data.patient.id}`} icon={Receipt}>
              Registrar cobro
            </ButtonLink>
          }
        />
      </Card>
    );
  }
  return (
    <Card padded={false} title="Cobros" subtitle={`Pagado ${formatUsd(total)}${pending ? ` · Pendiente ${formatUsd(pending)}` : ''}`}>
      <ul className="divide-y divide-slate-100 dark:divide-slate-800">
        {data.charges.map((c) => (
          <li key={c.id} className="flex items-center gap-3 px-4 py-3 sm:px-5">
            <div className="min-w-0 flex-1">
              <p className="truncate font-medium text-slate-800 dark:text-slate-100">{c.concept}</p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {folio('C', c.folio)} · {formatDateShort(c.chargedOn)} · {PAYMENT_METHOD_LABEL[c.method]}
              </p>
            </div>
            <Badge tone={c.status === 'PAGADO' ? 'green' : 'amber'}>{c.status === 'PAGADO' ? 'Pagado' : 'Pendiente'}</Badge>
            <span className="w-24 text-right font-semibold tabular-nums text-slate-900 dark:text-white">{formatUsd(c.amount)}</span>
          </li>
        ))}
      </ul>
    </Card>
  );
}

function Appointments({ data }: { data: Detail }) {
  if (data.appointments.length === 0) {
    return (
      <Card>
        <EmptyState icon={CalendarDays} title="Sin citas" />
      </Card>
    );
  }
  return (
    <Card padded={false}>
      <ul className="divide-y divide-slate-100 dark:divide-slate-800">
        {data.appointments.map((a) => (
          <li key={a.id}>
            <Link
              href={`/admin/agenda?fecha=${a.clinicDate}`}
              className={cx('flex items-center gap-3 px-4 py-3 transition hover:bg-slate-50 dark:hover:bg-slate-800/50 sm:px-5')}
            >
              <div className="min-w-0 flex-1">
                <p className="font-medium text-slate-800 dark:text-slate-100">{formatDateTime(a.startAt)}</p>
                <p className="truncate text-sm text-slate-500 dark:text-slate-400">{a.serviceName ?? 'Consulta'}</p>
              </div>
              <StatusBadge status={a.status} />
            </Link>
          </li>
        ))}
      </ul>
    </Card>
  );
}
