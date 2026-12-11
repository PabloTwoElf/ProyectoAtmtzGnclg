'use client';

/** Registrar o editar una consulta (evolución): motivo, signos vitales, examen, diagnósticos CIE-10, plan y adjuntos. */
import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { Baby, FileUp, Plus, X } from 'lucide-react';
import { api } from '../api';
import { AutoTexto, olvidarAprendido } from '../AutoTexto';
import { prepareUpload, uploadError } from '../files';
import { Button, Field, Input, Modal, Notice, Select, controlClass, cx, useToast } from '../ui';
import { searchCie10 } from '@/lib/medical/catalogs';
import { tieneDato } from '@/lib/medical/autocompletar';
import { bmi, pregnancyStatus } from '@/lib/medical/obstetrics';
import { evolutionInputSchema } from '@/lib/medical/schemas';
import { formatBytes, formatDateShort } from '@/lib/medical/format';
import { clinicDateOf, formatTime, todayInClinic } from '@/lib/schedule';
import { ATTACHMENT_KIND_LABEL, type AttachmentKind, type Diagnosis, type Evolution, type Patient, type Vitals } from '@/lib/medical/types';

const VITALS: Array<{ key: keyof Vitals; label: string; unit: string; step?: string; pregnancy?: boolean }> = [
  { key: 'systolic', label: 'PA sistólica', unit: 'mmHg' },
  { key: 'diastolic', label: 'PA diastólica', unit: 'mmHg' },
  { key: 'heartRate', label: 'Frec. cardiaca', unit: 'lpm' },
  { key: 'respRate', label: 'Frec. respiratoria', unit: 'rpm' },
  { key: 'temperature', label: 'Temperatura', unit: '°C', step: '0.1' },
  { key: 'spo2', label: 'Saturación', unit: '%' },
  { key: 'weight', label: 'Peso', unit: 'kg', step: '0.1' },
  { key: 'height', label: 'Talla', unit: 'cm' },
  { key: 'fetalHeartRate', label: 'FCF', unit: 'lpm', pregnancy: true },
  { key: 'fundalHeight', label: 'Altura uterina', unit: 'cm', pregnancy: true },
];

/** "2026-12-10T16:30" (hora de Ambato) desde un instante ISO */
function toLocalInput(iso: string) {
  return `${clinicDateOf(iso)}T${formatTime(iso)}`;
}

export function EvolutionModal({
  open,
  patient,
  evolution,
  appointmentId,
  onClose,
  onSaved,
}: {
  open: boolean;
  patient: Patient;
  evolution?: Evolution | null;
  appointmentId?: string | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const toast = useToast();
  const [visitAt, setVisitAt] = useState('');
  const [reason, setReason] = useState('');
  const [vitals, setVitals] = useState<Record<string, string>>({});
  const [physicalExam, setPhysicalExam] = useState('');
  const [diagnoses, setDiagnoses] = useState<Diagnosis[]>([]);
  const [plan, setPlan] = useState('');
  const [dxQuery, setDxQuery] = useState('');
  const [files, setFiles] = useState<File[]>([]);
  const [fileKind, setFileKind] = useState<AttachmentKind>('ECOGRAFIA');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    setVisitAt(toLocalInput(evolution?.visitAt ?? new Date().toISOString()));
    setReason(evolution?.reason ?? '');
    setVitals(
      Object.fromEntries(Object.entries(evolution?.vitals ?? {}).map(([k, v]) => [k, v === null || v === undefined ? '' : String(v)]))
    );
    setPhysicalExam(evolution?.physicalExam ?? '');
    setDiagnoses(evolution?.diagnoses ?? []);
    setPlan(evolution?.plan ?? '');
    setDxQuery('');
    setFiles([]);
    setError('');
  }, [open, evolution]);

  const visitDate = visitAt.slice(0, 10) || todayInClinic();
  const pregnancy = pregnancyStatus(patient, visitDate);
  const imc = bmi(Number(vitals.weight) || null, Number(vitals.height) || null);
  const suggestions = useMemo(() => searchCie10(dxQuery, 6), [dxQuery]);

  const addDiagnosis = (dx: Diagnosis) => {
    if (diagnoses.some((d) => d.code === dx.code && d.description === dx.description)) return;
    setDiagnoses([...diagnoses, dx]);
    setDxQuery('');
  };

  async function submit(event: FormEvent) {
    event.preventDefault();
    setError('');
    const body = {
      visitAt: `${visitAt}:00-05:00`,
      appointmentId: evolution ? evolution.appointmentId : appointmentId ?? null,
      reason,
      vitals,
      physicalExam,
      diagnoses,
      plan,
    };
    const check = evolutionInputSchema.safeParse(body);
    if (!check.success) {
      const issue = check.error.errors[0];
      const vital = VITALS.find((v) => issue.path[1] === v.key);
      setError(vital ? `${vital.label}: ${issue.message}` : issue.message);
      return;
    }
    for (const file of files) {
      const problem = uploadError(file);
      if (problem && !file.type.startsWith('image/')) {
        setError(problem);
        return;
      }
    }

    setSaving(true);
    try {
      const saved = evolution
        ? await api<{ evolution: Evolution }>(`/api/admin/evolutions/${evolution.id}`, { method: 'PATCH', body })
        : await api<{ evolution: Evolution }>(`/api/admin/patients/${patient.id}/evolutions`, { body });

      let failed = 0;
      for (const original of files) {
        const file = await prepareUpload(original);
        if (uploadError(file)) {
          failed++;
          continue;
        }
        const form = new FormData();
        form.append('file', file);
        form.append('kind', fileKind);
        form.append('evolutionId', saved.evolution.id);
        await api(`/api/admin/patients/${patient.id}/attachments`, { form }).catch(() => failed++);
      }
      olvidarAprendido(); // lo escrito pasa a ser sugerencia
      toast(failed ? `Consulta guardada; ${failed} archivo(s) no se pudieron subir` : evolution ? 'Consulta actualizada' : 'Consulta registrada', failed ? 'error' : 'success');
      onSaved();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={evolution ? 'Editar consulta' : 'Nueva consulta'}
      subtitle={`${patient.firstName} ${patient.lastName}`}
      size="xl"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancelar
          </Button>
          <Button type="submit" form="evolution-form" loading={saving}>
            {evolution ? 'Guardar cambios' : 'Guardar consulta'}
          </Button>
        </>
      }
    >
      <form id="evolution-form" onSubmit={submit} className="space-y-5" noValidate>
        {error && <Notice tone="error">{error}</Notice>}
        {tieneDato(patient.allergies) && (
          <Notice tone="error">
            <strong>Alergias:</strong> {patient.allergies}
          </Notice>
        )}

        <div className="grid gap-3 sm:grid-cols-[220px_1fr]">
          <Field label="Fecha y hora" required>
            <Input type="datetime-local" value={visitAt} onChange={(e) => setVisitAt(e.target.value)} required />
          </Field>
          <Field label="Motivo de consulta" required>
            <AutoTexto campo="reason" value={reason} onChange={setReason} placeholder="Ej.: control prenatal, dolor pélvico…" />
          </Field>
        </div>

        {pregnancy && (
          <div className="flex items-center gap-2.5 rounded-xl bg-blush-50 px-3.5 py-2.5 text-sm text-slate-700 dark:bg-blush-500/10 dark:text-slate-200">
            <Baby className="h-4 w-4 shrink-0 text-blush-500" aria-hidden />
            <span>
              Edad gestacional en esta consulta:{' '}
              <strong>
                {pregnancy.weeks} semanas {pregnancy.days} días
              </strong>{' '}
              · FPP {formatDateShort(pregnancy.fpp)}
            </span>
          </div>
        )}

        {/* Signos vitales */}
        <fieldset>
          <legend className="mb-2 text-sm font-semibold text-slate-800 dark:text-slate-100">
            Signos vitales <span className="font-normal text-slate-500">(opcionales)</span>
          </legend>
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 lg:grid-cols-5">
            {VITALS.filter((v) => !v.pregnancy || patient.pregnant || vitals[v.key]).map((v) => (
              <label key={v.key} className="block">
                <span className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">{v.label}</span>
                <span className="relative block">
                  <input
                    type="number"
                    inputMode="decimal"
                    step={v.step ?? '1'}
                    value={vitals[v.key] ?? ''}
                    onChange={(e) => setVitals({ ...vitals, [v.key]: e.target.value })}
                    className={cx(controlClass, 'pr-12')}
                  />
                  <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs text-slate-400">{v.unit}</span>
                </span>
              </label>
            ))}
            <div className="flex flex-col justify-end rounded-xl bg-slate-50 px-3 py-2 dark:bg-slate-800/60">
              <span className="text-xs font-medium text-slate-600 dark:text-slate-400">IMC</span>
              <span className="text-base font-semibold text-slate-900 dark:text-white">{imc ?? '—'}</span>
            </div>
          </div>
        </fieldset>

        <Field label="Examen físico">
          <AutoTexto campo="physicalExam" value={physicalExam} onChange={setPhysicalExam} multiline rows={3} placeholder="Hallazgos del examen físico y ginecológico" />
        </Field>

        {/* Diagnósticos */}
        <div>
          <p className="mb-1.5 text-sm font-medium text-slate-700 dark:text-slate-300">Diagnósticos (CIE-10)</p>
          {diagnoses.length > 0 && (
            <ul className="mb-2 space-y-1.5">
              {diagnoses.map((d, i) => (
                <li key={`${d.code}-${i}`} className="flex items-center gap-2 rounded-lg bg-brand-50 px-3 py-1.5 text-sm dark:bg-brand-500/10">
                  {d.code && <span className="font-mono text-xs font-semibold text-brand-700 dark:text-brand-200">{d.code}</span>}
                  <span className="min-w-0 flex-1 truncate text-slate-800 dark:text-slate-100">{d.description}</span>
                  <button
                    type="button"
                    onClick={() => setDiagnoses(diagnoses.filter((_, j) => j !== i))}
                    className="rounded p-0.5 text-slate-400 hover:text-red-600"
                    aria-label={`Quitar ${d.description}`}
                  >
                    <X className="h-4 w-4" />
                  </button>
                </li>
              ))}
            </ul>
          )}
          <div className="relative">
            <input
              value={dxQuery}
              onChange={(e) => setDxQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  if (suggestions[0]) addDiagnosis(suggestions[0]);
                }
              }}
              placeholder="Buscar: embarazo, Z34, vaginitis, ovario poliquístico…"
              className={controlClass}
              aria-label="Buscar diagnóstico CIE-10"
            />
            {dxQuery.trim().length > 1 && (
              <ul className="absolute z-20 mt-1 max-h-60 w-full overflow-y-auto rounded-xl border border-slate-200 bg-white p-1 shadow-xl dark:border-slate-700 dark:bg-slate-900">
                {suggestions.map((dx) => (
                  <li key={dx.code}>
                    <button
                      type="button"
                      onClick={() => addDiagnosis(dx)}
                      className="flex w-full items-start gap-2 rounded-lg px-3 py-2 text-left text-sm hover:bg-brand-50 dark:hover:bg-slate-800"
                    >
                      <span className="w-14 shrink-0 font-mono text-xs font-semibold text-brand-700 dark:text-brand-200">{dx.code}</span>
                      <span className="text-slate-700 dark:text-slate-200">{dx.description}</span>
                    </button>
                  </li>
                ))}
                <li>
                  <button
                    type="button"
                    onClick={() => addDiagnosis({ code: '', description: dxQuery.trim() })}
                    className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm text-slate-600 hover:bg-slate-50 dark:text-slate-300 dark:hover:bg-slate-800"
                  >
                    <Plus className="h-4 w-4" aria-hidden /> Agregar “{dxQuery.trim()}” sin código
                  </button>
                </li>
              </ul>
            )}
          </div>
        </div>

        <Field label="Plan / indicaciones">
          <AutoTexto campo="plan" value={plan} onChange={setPlan} multiline rows={3} placeholder="Exámenes solicitados, tratamiento, próximo control…" />
        </Field>

        {/* Adjuntos */}
        <div className="rounded-2xl border border-dashed border-slate-300 p-4 dark:border-slate-700">
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="outline" size="sm" icon={FileUp} onClick={() => fileInput.current?.click()}>
              Adjuntar ecografías o exámenes
            </Button>
            <Select value={fileKind} onChange={(e) => setFileKind(e.target.value as AttachmentKind)} className="h-8 w-auto py-0 text-xs" aria-label="Tipo de archivo">
              {Object.entries(ATTACHMENT_KIND_LABEL).map(([k, label]) => (
                <option key={k} value={k}>
                  {label}
                </option>
              ))}
            </Select>
            <span className="text-xs text-slate-500 dark:text-slate-400">JPG, PNG o PDF · hasta 4 MB (las fotos se comprimen solas)</span>
          </div>
          <input
            ref={fileInput}
            type="file"
            multiple
            accept="image/jpeg,image/png,image/webp,application/pdf"
            className="hidden"
            onChange={(e) => {
              setFiles([...files, ...Array.from(e.target.files ?? [])].slice(0, 10));
              e.target.value = '';
            }}
          />
          {files.length > 0 && (
            <ul className="mt-3 space-y-1">
              {files.map((f, i) => (
                <li key={`${f.name}-${i}`} className="flex items-center gap-2 text-sm text-slate-700 dark:text-slate-200">
                  <span className="min-w-0 flex-1 truncate">{f.name}</span>
                  <span className="text-xs text-slate-400">{formatBytes(f.size)}</span>
                  <button type="button" onClick={() => setFiles(files.filter((_, j) => j !== i))} className="text-slate-400 hover:text-red-600" aria-label={`Quitar ${f.name}`}>
                    <X className="h-4 w-4" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </form>
    </Modal>
  );
}
