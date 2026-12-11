'use client';

import { useEffect, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { BookmarkPlus, CheckCircle2, Download, FilePen, FileStack, Pill, Plus, Printer, Send, Trash2, TriangleAlert, X } from 'lucide-react';
import { api, useApi } from '@/components/admin/api';
import { AutoTexto, olvidarAprendido, useAprendido } from '@/components/admin/AutoTexto';
import { PatientPicker, toPicked, type PickedPatient } from '@/components/admin/PatientPicker';
import { downloadBlob } from '@/components/admin/files';
import { prescriptionFileName, prescriptionPdf, sharePdf } from '@/components/admin/pdf';
import { Button, ButtonLink, Card, EmptyState, Field, Input, LoadingBlock, Notice, PageHeader, Select, buttonClass, useToast } from '@/components/admin/ui';
import { CIE10_FRECUENTES, MEDICAMENTOS_SUGERIDOS } from '@/lib/medical/catalogs';
import { dosisDe, tieneDato } from '@/lib/medical/autocompletar';
import { prescriptionInputSchema } from '@/lib/medical/schemas';
import { folio, formatDateShort } from '@/lib/medical/format';
import { addDays, todayInClinic } from '@/lib/schedule';
import type { Patient, Prescription, PrescriptionItem, PrescriptionTemplate } from '@/lib/medical/types';

const emptyItem = (): PrescriptionItem => ({ medication: '', quantity: '', dose: '', frequency: '', duration: '' });

export default function PrescriptionsPage() {
  const toast = useToast();
  const [patient, setPatient] = useState<PickedPatient | null>(null);
  const [diagnosis, setDiagnosis] = useState('');
  const [items, setItems] = useState<PrescriptionItem[]>([emptyItem()]);
  const [instructions, setInstructions] = useState('');
  const [nextVisit, setNextVisit] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [issued, setIssued] = useState<Prescription | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const recent = useApi<{ prescriptions: Prescription[] }>('/api/admin/prescriptions');
  const templates = useApi<{ templates: PrescriptionTemplate[] }>('/api/admin/templates');

  // ?paciente=<id> llega desde la ficha de la paciente
  useEffect(() => {
    const id = new URLSearchParams(window.location.search).get('paciente');
    if (!id) return;
    api<{ patient: Patient }>(`/api/admin/patients/${id}`)
      .then(({ patient }) => setPatient(toPicked(patient)))
      .catch(() => undefined);
  }, []);

  const aprendido = useAprendido();
  const updateItem = (index: number, patch: Partial<PrescriptionItem>) =>
    setItems((list) =>
      list.map((item, i) => {
        if (i !== index) return item;
        const next = { ...item, ...patch };
        // Medicamento ya recetado antes: pone su cantidad, dosis, frecuencia y duración de siempre
        const vacio = !next.quantity && !next.dose && !next.frequency && !next.duration;
        const dosis = patch.medication !== undefined && vacio ? dosisDe(patch.medication, aprendido) : null;
        return dosis ? { ...next, ...dosis } : next;
      })
    );

  function applyTemplate(id: string) {
    const template = templates.data?.templates.find((t) => t.id === id);
    if (!template) return;
    setItems(template.items.map((i) => ({ ...i })));
    setInstructions(template.instructions ?? '');
    if (template.diagnosis) setDiagnosis(template.diagnosis);
    toast(`Plantilla "${template.name}" aplicada`, 'info');
  }

  function reset() {
    setIssued(null);
    setDiagnosis('');
    setItems([emptyItem()]);
    setInstructions('');
    setNextVisit('');
    setError('');
  }

  const filledItems = () => items.filter((i) => i.medication.trim());

  async function submit(event: FormEvent) {
    event.preventDefault();
    setError('');
    const body = { patientId: patient?.id ?? '', evolutionId: null, diagnosis, items: filledItems(), instructions, nextVisit };
    const check = prescriptionInputSchema.safeParse(body);
    if (!check.success) {
      setError(check.error.errors[0]?.message ?? 'Revisa la receta');
      return;
    }
    setSaving(true);
    try {
      const { prescription } = await api<{ prescription: Prescription }>('/api/admin/prescriptions', { body });
      setIssued(prescription);
      olvidarAprendido(); // medicamentos, dosis e indicaciones pasan a ser sugerencias
      toast(`Receta ${folio('R', prescription.folio)} emitida`);
      recent.reload();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSaving(false);
    }
  }

  async function saveTemplate() {
    const list = filledItems();
    if (!list.length) {
      setError('Agrega al menos un medicamento para guardar la plantilla');
      return;
    }
    const name = window.prompt('Nombre de la plantilla (ej.: Control prenatal 1.er trimestre)');
    if (!name?.trim()) return;
    try {
      await api('/api/admin/templates', { body: { name: name.trim(), diagnosis, items: list, instructions } });
      toast('Plantilla guardada');
      templates.reload();
    } catch (err) {
      toast((err as Error).message, 'error');
    }
  }

  async function deleteTemplate(t: PrescriptionTemplate) {
    if (!window.confirm(`¿Eliminar la plantilla "${t.name}"?`)) return;
    try {
      await api(`/api/admin/templates/${t.id}`, { method: 'DELETE' });
      toast('Plantilla eliminada');
      templates.reload();
    } catch (err) {
      toast((err as Error).message, 'error');
    }
  }

  async function download(rx: Prescription) {
    setBusy(`pdf-${rx.id}`);
    try {
      downloadBlob(await prescriptionPdf(rx), prescriptionFileName(rx));
    } catch {
      toast('No se pudo generar el PDF', 'error');
    } finally {
      setBusy(null);
    }
  }

  async function share(rx: Prescription) {
    setBusy(`wa-${rx.id}`);
    try {
      const blob = await prescriptionPdf(rx);
      const result = await sharePdf(
        blob,
        prescriptionFileName(rx),
        rx.patientPhone,
        `Hola ${rx.patientName.split(' ')[0]}, le envío su receta médica (${folio('R', rx.folio)}) del Dr. Álex Criollo.`
      );
      if (result === 'fallback') toast('PDF descargado: adjúntalo en el chat de WhatsApp que se abrió', 'info');
    } catch {
      toast('No se pudo compartir la receta', 'error');
    } finally {
      setBusy(null);
    }
  }

  return (
    <>
      <PageHeader
        title="Recetas"
        subtitle="La receta sale en tu hoja membretada: edítala, imprímela, descárgala o envíala por WhatsApp."
        actions={
          <ButtonLink href="/admin/recetas/hoja" variant="outline" icon={FilePen}>
            Hoja en blanco
          </ButtonLink>
        }
      />

      <div className="grid gap-4 lg:grid-cols-5">
        <div className="lg:col-span-3">
          {issued ? (
            <Card>
              <div className="flex flex-col items-center py-6 text-center">
                <span className="flex h-14 w-14 items-center justify-center rounded-full bg-emerald-100 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-300">
                  <CheckCircle2 className="h-7 w-7" aria-hidden />
                </span>
                <h2 className="mt-3 text-lg font-semibold text-slate-900 dark:text-white">Receta {folio('R', issued.folio)} emitida</h2>
                <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                  {issued.patientName} · {issued.items.length} {issued.items.length === 1 ? 'medicamento' : 'medicamentos'}
                </p>
                <div className="mt-5 flex flex-wrap justify-center gap-2">
                  <ButtonLink href={`/admin/recetas/hoja?id=${issued.id}`} icon={Printer}>
                    Editar e imprimir
                  </ButtonLink>
                  <Button variant="outline" icon={Download} loading={busy === `pdf-${issued.id}`} onClick={() => download(issued)}>
                    Descargar PDF
                  </Button>
                  <Button variant="whatsapp" icon={Send} loading={busy === `wa-${issued.id}`} onClick={() => share(issued)}>
                    Enviar por WhatsApp
                  </Button>
                  <Button variant="outline" icon={Plus} onClick={reset}>
                    Nueva receta
                  </Button>
                </div>
              </div>
            </Card>
          ) : (
            <Card title="Nueva receta">
              <form onSubmit={submit} className="space-y-4" noValidate>
                {error && <Notice tone="error">{error}</Notice>}

                <Field label="Paciente" required>
                  <PatientPicker value={patient} onChange={setPatient} />
                </Field>
                {tieneDato(patient?.allergies) && (
                  <Notice tone="error">
                    <strong>Alergias:</strong> {patient.allergies}
                  </Notice>
                )}

                <div className="grid gap-3 sm:grid-cols-2">
                  <Field label="Plantilla" hint="Carga medicamentos e indicaciones frecuentes.">
                    <Select value="" onChange={(e) => applyTemplate(e.target.value)} disabled={!templates.data?.templates.length}>
                      <option value="">{templates.data?.templates.length ? 'Elegir plantilla…' : 'Sin plantillas guardadas'}</option>
                      {templates.data?.templates.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.name}
                        </option>
                      ))}
                    </Select>
                  </Field>
                  <Field label="Diagnóstico" hint="Opcional; sale impreso en la receta.">
                    <Input value={diagnosis} onChange={(e) => setDiagnosis(e.target.value)} list="cie10-list" placeholder="Ej.: Z34.0 Supervisión de primer embarazo normal" />
                  </Field>
                </div>

                {/* Medicamentos */}
                <div>
                  <p className="mb-2 text-sm font-medium text-slate-700 dark:text-slate-300">
                    Medicamentos <span className="text-red-500">*</span>
                  </p>
                  <ol className="space-y-3">
                    {items.map((item, i) => (
                      <li key={i} className="rounded-2xl border border-slate-200 p-3 dark:border-slate-800">
                        <div className="mb-2 flex items-center gap-2">
                          <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-brand-100 text-xs font-bold text-brand-700 dark:bg-brand-500/20 dark:text-brand-200">
                            {i + 1}
                          </span>
                          <AutoTexto
                            campo="medication"
                            entero
                            extra={MEDICAMENTOS_SUGERIDOS}
                            value={item.medication}
                            onChange={(medication) => updateItem(i, { medication })}
                            placeholder="Medicamento, concentración y forma (ej.: Ácido fólico 1 mg tabletas)"
                            className="min-w-0 flex-1"
                            aria-label={`Medicamento ${i + 1}`}
                          />
                          {items.length > 1 && (
                            <button
                              type="button"
                              onClick={() => setItems(items.filter((_, j) => j !== i))}
                              className="rounded-lg p-2 text-slate-400 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-500/10"
                              aria-label={`Quitar medicamento ${i + 1}`}
                            >
                              <X className="h-4 w-4" />
                            </button>
                          )}
                        </div>
                        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                          <AutoTexto campo="quantity" entero value={item.quantity} onChange={(quantity) => updateItem(i, { quantity })} placeholder="Cantidad: 30 (treinta)" aria-label="Cantidad" />
                          <AutoTexto campo="dose" entero value={item.dose} onChange={(dose) => updateItem(i, { dose })} placeholder="Dosis: 1 tableta" aria-label="Dosis" />
                          <AutoTexto campo="frequency" entero value={item.frequency} onChange={(frequency) => updateItem(i, { frequency })} placeholder="Frecuencia: cada 24 h" aria-label="Frecuencia" />
                          <AutoTexto campo="duration" entero value={item.duration} onChange={(duration) => updateItem(i, { duration })} placeholder="Duración: 30 días" aria-label="Duración" />
                        </div>
                      </li>
                    ))}
                  </ol>
                  {items.length < 20 && (
                    <Button variant="ghost" size="sm" icon={Plus} className="mt-2" onClick={() => setItems([...items, emptyItem()])}>
                      Agregar medicamento
                    </Button>
                  )}
                </div>

                <Field label="Indicaciones generales">
                  <AutoTexto campo="instructions" value={instructions} onChange={setInstructions} multiline rows={3} placeholder="Dieta, signos de alarma, reposo, cuidados…" />
                </Field>

                <div className="grid gap-3 sm:grid-cols-2">
                  <Field label="Próximo control" hint="Opcional">
                    <Input type="date" value={nextVisit} min={addDays(todayInClinic(), 1)} onChange={(e) => setNextVisit(e.target.value)} />
                  </Field>
                </div>

                <div className="flex flex-wrap justify-end gap-2 border-t border-slate-100 pt-4 dark:border-slate-800">
                  <Button variant="outline" icon={BookmarkPlus} onClick={saveTemplate}>
                    Guardar como plantilla
                  </Button>
                  <Button type="submit" icon={Pill} loading={saving}>
                    Emitir receta
                  </Button>
                </div>
              </form>
            </Card>
          )}
        </div>

        <div className="space-y-4 lg:col-span-2">
          <Card title="Recetas recientes" padded={false}>
            {recent.loading && !recent.data ? (
              <LoadingBlock />
            ) : !recent.data?.prescriptions.length ? (
              <EmptyState icon={Pill} title="Todavía no hay recetas" />
            ) : (
              <ul className="max-h-[520px] divide-y divide-slate-100 overflow-y-auto dark:divide-slate-800">
                {recent.data.prescriptions.slice(0, 30).map((rx) => (
                  <li key={rx.id} className="flex items-center gap-2 px-4 py-3">
                    <div className="min-w-0 flex-1">
                      <Link href={`/admin/pacientes/${rx.patientId}?tab=recetas`} className="block truncate text-sm font-semibold text-slate-800 hover:text-brand-700 dark:text-slate-100 dark:hover:text-brand-300">
                        {rx.patientName}
                      </Link>
                      <p className="truncate text-xs text-slate-500 dark:text-slate-400">
                        {folio('R', rx.folio)} · {formatDateShort(rx.issuedAt)} · {rx.items.map((i) => i.medication.split(' ')[0]).join(', ')}
                      </p>
                    </div>
                    <Link href={`/admin/recetas/hoja?id=${rx.id}`} className={buttonClass('ghost', 'icon')} aria-label={`Editar e imprimir ${folio('R', rx.folio)}`} title="Editar e imprimir">
                      <Printer className="h-4 w-4" />
                    </Link>
                    <Button variant="ghost" size="icon" loading={busy === `pdf-${rx.id}`} onClick={() => download(rx)} aria-label={`Descargar ${folio('R', rx.folio)}`} title="PDF">
                      {busy !== `pdf-${rx.id}` && <Download className="h-4 w-4" />}
                    </Button>
                    <Button variant="ghost" size="icon" loading={busy === `wa-${rx.id}`} onClick={() => share(rx)} aria-label={`Enviar ${folio('R', rx.folio)} por WhatsApp`} title="WhatsApp" className="text-emerald-600 dark:text-emerald-400">
                      {busy !== `wa-${rx.id}` && <Send className="h-4 w-4" />}
                    </Button>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          <Card title="Plantillas" subtitle="Recetas frecuentes listas para usar." padded={false}>
            {!templates.data?.templates.length ? (
              <EmptyState icon={FileStack} title="Sin plantillas" text="Arma una receta y pulsa “Guardar como plantilla”." />
            ) : (
              <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                {templates.data.templates.map((t) => (
                  <li key={t.id} className="flex items-center gap-2 px-4 py-3">
                    <button type="button" onClick={() => applyTemplate(t.id)} className="min-w-0 flex-1 text-left" disabled={Boolean(issued)}>
                      <span className="block truncate text-sm font-semibold text-slate-800 dark:text-slate-100">{t.name}</span>
                      <span className="block truncate text-xs text-slate-500 dark:text-slate-400">{t.items.map((i) => i.medication).join(' · ')}</span>
                    </button>
                    <Button variant="ghost" size="icon" onClick={() => deleteTemplate(t)} aria-label={`Eliminar plantilla ${t.name}`} className="hover:text-red-600">
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          <p className="flex items-start gap-2 px-1 text-xs text-slate-500 dark:text-slate-400">
            <TriangleAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />
            Revisa dosis y alergias antes de emitir. La receta impresa necesita tu firma.
          </p>
        </div>
      </div>

      <datalist id="cie10-list">
        {CIE10_FRECUENTES.map((d) => (
          <option key={d.code} value={`${d.code} ${d.description}`} />
        ))}
      </datalist>
    </>
  );
}
