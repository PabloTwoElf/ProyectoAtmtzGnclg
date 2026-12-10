'use client';

/**
 * Receta en la hoja membretada: se editan los textos, se ve el resultado y se imprime o descarga.
 *   /admin/recetas/hoja?id=<receta>  → parte de una receta emitida
 *   /admin/recetas/hoja              → hoja en blanco (certificados, pedidos de exámenes…)
 * Los cambios se guardan en este equipo; la receta registrada en la historia no cambia.
 */
import { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, Download, Printer, RotateCcw, Send } from 'lucide-react';
import { api } from '@/components/admin/api';
import { downloadBlob } from '@/components/admin/files';
import { HojaPreview } from '@/components/admin/HojaPreview';
import { hojaPdf, measureHoja, prescriptionFileName, printNeedsNewTab, printPdf, sharePdf } from '@/components/admin/pdf';
import { BLANK_KEY, blankHoja, forgetHoja, hojaFromPrescription, saveHoja, storedHoja, type HojaReceta } from '@/components/admin/receta-hoja';
import { Badge, Button, ButtonLink, Card, Checkbox, Field, Input, LoadingBlock, Notice, PageHeader, Textarea, useToast } from '@/components/admin/ui';
import { folio } from '@/lib/medical/format';
import type { Prescription } from '@/lib/medical/types';
import { todayInClinic } from '@/lib/schedule';

export default function HojaRecetaPage() {
  const toast = useToast();
  const [rx, setRx] = useState<Prescription | null>(null);
  const [key, setKey] = useState<string | null>(null);
  const [hoja, setHoja] = useState<HojaReceta | null>(null);
  const [error, setError] = useState('');
  const [fit, setFit] = useState({ scale: 1, pages: 1 });
  const [busy, setBusy] = useState<'print' | 'pdf' | 'wa' | null>(null);

  useEffect(() => {
    const id = new URLSearchParams(window.location.search).get('id');
    if (!id) {
      setKey(BLANK_KEY);
      setHoja(storedHoja(BLANK_KEY) ?? blankHoja());
      return;
    }
    api<{ prescription: Prescription }>(`/api/admin/prescriptions/${id}`)
      .then(({ prescription }) => {
        setRx(prescription);
        setKey(prescription.id);
        setHoja(storedHoja(prescription.id) ?? hojaFromPrescription(prescription));
      })
      .catch((err) => setError((err as Error).message));
  }, []);

  // Tamaño de letra para que entre en una hoja (lo calcula el mismo motor del PDF)
  useEffect(() => {
    if (!hoja) return;
    const timer = setTimeout(() => {
      measureHoja(hoja)
        .then(setFit)
        .catch(() => undefined);
    }, 200);
    return () => clearTimeout(timer);
  }, [hoja]);

  const original = useMemo(() => (rx ? hojaFromPrescription(rx) : blankHoja()), [rx]);
  const edited = hoja !== null && JSON.stringify(hoja) !== JSON.stringify(original);

  function update(patch: Partial<HojaReceta>) {
    if (!hoja || !key) return;
    const next = { ...hoja, ...patch };
    setHoja(next);
    saveHoja(key, next);
  }

  function restore() {
    if (!key) return;
    if (edited && !window.confirm(rx ? 'Se descartan los cambios y vuelve el texto de la receta registrada. ¿Continuar?' : 'Se borra la hoja. ¿Continuar?')) return;
    forgetHoja(key);
    setHoja(original);
  }

  const fileName = rx
    ? prescriptionFileName(rx)
    : `Hoja-${(hoja?.patient.split(' ')[0] || 'membretada').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^A-Za-z0-9-]/g, '')}-${todayInClinic()}.pdf`;

  async function print() {
    if (!hoja) return;
    // En celulares y Safari el PDF se abre en otra pestaña: se abre ya, antes de generarlo, para que no la bloqueen
    const tab = printNeedsNewTab() ? window.open('', '_blank') : null;
    setBusy('print');
    try {
      printPdf(await hojaPdf(hoja), tab);
    } catch (err) {
      tab?.close();
      toast((err as Error).message || 'No se pudo preparar la impresión', 'error');
    } finally {
      setBusy(null);
    }
  }

  async function download() {
    if (!hoja) return;
    setBusy('pdf');
    try {
      downloadBlob(await hojaPdf(hoja), fileName);
    } catch (err) {
      toast((err as Error).message || 'No se pudo generar el PDF', 'error');
    } finally {
      setBusy(null);
    }
  }

  async function share() {
    if (!hoja || !rx) return;
    setBusy('wa');
    try {
      const result = await sharePdf(
        await hojaPdf(hoja),
        fileName,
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

  const actions = (
    <>
      <Button icon={Printer} loading={busy === 'print'} disabled={!hoja} onClick={print}>
        Imprimir
      </Button>
      <Button variant="outline" icon={Download} loading={busy === 'pdf'} disabled={!hoja} onClick={download}>
        Descargar PDF
      </Button>
      {rx && (
        <Button variant="whatsapp" icon={Send} loading={busy === 'wa'} onClick={share}>
          WhatsApp
        </Button>
      )}
    </>
  );

  return (
    <>
      <PageHeader
        title={rx ? `Receta ${folio('R', rx.folio)} en hoja membretada` : 'Hoja membretada'}
        subtitle={rx ? `${rx.patientName} · edita el texto, revisa la hoja e imprímela o descárgala.` : 'Hoja en blanco con tu membrete: certificados, pedidos de exámenes, indicaciones…'}
        actions={
          <ButtonLink href="/admin/recetas" variant="ghost" icon={ArrowLeft}>
            Recetas
          </ButtonLink>
        }
      />

      {error ? (
        <Notice tone="error">{error}</Notice>
      ) : !hoja ? (
        <LoadingBlock />
      ) : (
        <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,400px)_minmax(0,1fr)]">
          <Card
            title="Texto de la hoja"
            subtitle={edited ? <Badge tone="amber">Con cambios guardados en este equipo</Badge> : 'Toca cualquier campo para cambiarlo'}
            actions={
              <Button variant="ghost" size="sm" icon={RotateCcw} onClick={restore} disabled={!edited}>
                {rx ? 'Restablecer' : 'Limpiar'}
              </Button>
            }
          >
            <div className="space-y-3">
              <Field label="Fecha">
                <Input value={hoja.date} onChange={(e) => update({ date: e.target.value })} />
              </Field>
              <Field label="Paciente">
                <Input value={hoja.patient} onChange={(e) => update({ patient: e.target.value })} />
              </Field>
              <div className="grid grid-cols-2 gap-3">
                <Field label="Cédula">
                  <Input value={hoja.cedula} onChange={(e) => update({ cedula: e.target.value })} inputMode="numeric" />
                </Field>
                <Field label="Edad">
                  <Input value={hoja.age} onChange={(e) => update({ age: e.target.value })} />
                </Field>
              </div>
              <Field label="Diagnóstico">
                <Input value={hoja.diagnosis} onChange={(e) => update({ diagnosis: e.target.value })} />
              </Field>
              <Checkbox label="Mostrar «Rp.»" checked={hoja.showRp} onChange={(showRp) => update({ showRp })} />
              <Field label={hoja.showRp ? 'Medicamentos' : 'Texto'} hint="«1. …» sale en negrita; una línea que empieza con espacios sale sangrada (dosis y frecuencia).">
                <Textarea value={hoja.body} onChange={(e) => update({ body: e.target.value })} rows={10} className="font-[450] leading-relaxed" spellCheck />
              </Field>
              <Field label="Indicaciones">
                <Textarea value={hoja.instructions} onChange={(e) => update({ instructions: e.target.value })} rows={4} spellCheck />
              </Field>
              <Field label="Próximo control">
                <Input value={hoja.nextVisit} onChange={(e) => update({ nextVisit: e.target.value })} placeholder="Ej.: 7 de enero de 2027" />
              </Field>
              {rx && (
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Los cambios valen para imprimir y enviar esta receta desde este equipo. La receta registrada en la historia clínica no cambia.
                </p>
              )}
            </div>
          </Card>

          <div className="space-y-3 lg:sticky lg:top-20">
            <div className="flex flex-wrap items-center justify-end gap-2">{actions}</div>
            {fit.pages > 1 ? (
              <Notice tone="warning">El texto no entra en una hoja: el PDF seguirá en una segunda. Acórtalo si prefieres una sola.</Notice>
            ) : fit.scale < 1 ? (
              <Notice tone="info">Se achicó un poco la letra para que todo entre en una hoja.</Notice>
            ) : null}
            <div className="mx-auto w-full max-w-[720px]">
              <HojaPreview hoja={hoja} scale={fit.scale} pages={fit.pages} />
            </div>
          </div>
        </div>
      )}
    </>
  );
}
