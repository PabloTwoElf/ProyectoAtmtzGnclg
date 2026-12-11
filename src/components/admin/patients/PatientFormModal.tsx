'use client';

/** Crear o editar la ficha de una paciente (datos, antecedentes y sección gineco-obstétrica). */
import { useEffect, useMemo, useState, type FormEvent, type ReactNode } from 'react';
import { Baby } from 'lucide-react';
import { api, fieldErrors } from '../api';
import { AutoTexto, olvidarAprendido } from '../AutoTexto';
import { Button, Checkbox, Field, Input, Modal, Notice, Select, Textarea, useToast } from '../ui';
import { BLOOD_TYPES } from '@/lib/medical/catalogs';
import { ageFrom, obstetricFormula, obstetricWarnings, pregnancyStatus } from '@/lib/medical/obstetrics';
import { cedulaDudosa, patientInputSchema } from '@/lib/medical/schemas';
import type { PatientDraft } from '@/lib/medical/borrador';
import { formatDateShort } from '@/lib/medical/format';
import { todayInClinic } from '@/lib/schedule';
import type { Patient, PatientInput } from '@/lib/medical/types';

type FormState = Record<keyof PatientInput, string | boolean>;

const TEXT_FIELDS: Array<keyof PatientInput> = [
  'cedula', 'firstName', 'lastName', 'birthDate', 'phone', 'email', 'address', 'bloodType', 'allergies',
  'personalHistory', 'surgicalHistory', 'familyHistory', 'cycles', 'contraception', 'fum', 'fppUltrasound', 'lastPap', 'notes',
];

function toForm(p?: Patient | null, draft?: PatientDraft): FormState {
  const base = {
    idType: p?.idType ?? 'CEDULA',
    menarche: p?.menarche != null ? String(p.menarche) : '',
    gestas: String(p?.gestas ?? 0),
    partos: String(p?.partos ?? 0),
    abortos: String(p?.abortos ?? 0),
    cesareas: String(p?.cesareas ?? 0),
    pregnant: p?.pregnant ?? false,
  } as FormState;
  for (const key of TEXT_FIELDS) base[key] = (p?.[key] as string | null) ?? '';
  if (!p && draft) Object.assign(base, Object.fromEntries(Object.entries(draft).filter(([, v]) => v)));
  return base;
}

function Section({ title, children, aside }: { title: string; children: ReactNode; aside?: ReactNode }) {
  return (
    <fieldset className="rounded-2xl border border-slate-200 p-4 dark:border-slate-800">
      <legend className="px-1.5 text-sm font-semibold text-slate-800 dark:text-slate-100">{title}</legend>
      {aside}
      <div className="grid gap-3 sm:grid-cols-2">{children}</div>
    </fieldset>
  );
}

export function PatientFormModal({
  open,
  patient,
  draft,
  onClose,
  onSaved,
}: {
  open: boolean;
  patient?: Patient | null;
  draft?: PatientDraft;
  onClose: () => void;
  onSaved: (patient: Patient) => void;
}) {
  const toast = useToast();
  const [form, setForm] = useState<FormState>(() => toForm(patient, draft));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setForm(toForm(patient, draft));
    setErrors({});
    setError('');
    // eslint-disable-next-line react-hooks/exhaustive-deps -- el borrador solo cuenta al abrir
  }, [open, patient]);

  const set = (key: keyof PatientInput) => (value: string | boolean) => setForm((f) => ({ ...f, [key]: value }));
  const text = (key: keyof PatientInput) => ({
    value: form[key] as string,
    onChange: (e: { target: { value: string } }) => set(key)(e.target.value),
    'aria-invalid': errors[key] ? true : undefined,
  });

  const auto = (key: keyof PatientInput) => ({
    value: form[key] as string,
    onChange: (value: string) => set(key)(value),
    'aria-invalid': errors[key] ? true : undefined,
  });

  const today = todayInClinic();
  const age = ageFrom(form.birthDate as string, today);
  const pregnancy = useMemo(
    () =>
      form.pregnant
        ? pregnancyStatus({ pregnant: true, fum: (form.fum as string) || null, fppUltrasound: (form.fppUltrasound as string) || null }, today)
        : null,
    [form.pregnant, form.fum, form.fppUltrasound, today]
  );

  const warnings = obstetricWarnings({
    gestas: Number(form.gestas) || 0,
    partos: Number(form.partos) || 0,
    abortos: Number(form.abortos) || 0,
    cesareas: Number(form.cesareas) || 0,
    pregnant: Boolean(form.pregnant),
  });

  async function submit(event: FormEvent) {
    event.preventDefault();
    // Abierta desde el buscador de una receta o un cobro: que no envíe también ese formulario
    event.stopPropagation();
    setError('');
    setErrors({});
    // Misma validación que el servidor, para marcar cada campo antes de enviar
    const check = patientInputSchema.safeParse(form);
    if (!check.success) {
      const fields = check.error.flatten().fieldErrors as Record<string, string[] | undefined>;
      setErrors(Object.fromEntries(Object.entries(fields).map(([key, messages]) => [key, messages?.[0] ?? ''])));
      setError('Revisa los campos marcados en rojo.');
      return;
    }
    setSaving(true);
    try {
      const body = { ...form };
      const result = patient
        ? await api<{ patient: Patient }>(`/api/admin/patients/${patient.id}`, { method: 'PATCH', body: { data: body } })
        : await api<{ patient: Patient }>('/api/admin/patients', { body });
      toast(patient ? 'Ficha actualizada' : 'Paciente registrada');
      olvidarAprendido(); // lo escrito pasa a ser sugerencia
      onSaved(result.patient);
    } catch (err) {
      setErrors(fieldErrors(err));
      setError((err as Error).message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={patient ? 'Editar ficha' : 'Nueva paciente'}
      subtitle={patient ? `${patient.firstName} ${patient.lastName}` : 'Solo cédula, nombres y WhatsApp son obligatorios.'}
      size="xl"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancelar
          </Button>
          <Button type="submit" form="patient-form" loading={saving}>
            {patient ? 'Guardar cambios' : 'Registrar paciente'}
          </Button>
        </>
      }
    >
      <form id="patient-form" onSubmit={submit} className="space-y-5" noValidate>
        {error && <Notice tone="error">{error}</Notice>}

        <Section title="Datos personales">
          <Field
            label="Documento"
            required
            error={errors.cedula}
            hint={
              cedulaDudosa(form.idType as string, form.cedula as string) ? (
                <span className="text-amber-700 dark:text-amber-300">
                  ⚠ El último dígito no cuadra con una cédula ecuatoriana. Revísala; si está bien escrita, guarda igual.
                </span>
              ) : undefined
            }
          >
            <div className="flex gap-2">
              <Select value={form.idType as string} onChange={(e) => set('idType')(e.target.value)} className="w-32 shrink-0" aria-label="Tipo de documento">
                <option value="CEDULA">Cédula</option>
                <option value="PASAPORTE">Pasaporte</option>
              </Select>
              <Input {...text('cedula')} inputMode={form.idType === 'CEDULA' ? 'numeric' : 'text'} maxLength={20} required />
            </div>
          </Field>
          <Field label="Fecha de nacimiento" error={errors.birthDate} hint={age !== null ? `${age} años` : undefined}>
            <Input type="date" max={today} {...text('birthDate')} />
          </Field>
          <Field label="Nombres" required error={errors.firstName}>
            <Input {...text('firstName')} autoComplete="off" required />
          </Field>
          <Field label="Apellidos" required error={errors.lastName}>
            <Input {...text('lastName')} autoComplete="off" required />
          </Field>
          <Field label="WhatsApp / teléfono" required error={errors.phone}>
            <Input {...text('phone')} inputMode="tel" placeholder="099 123 4567" required />
          </Field>
          <Field label="Correo" error={errors.email}>
            <Input type="email" {...text('email')} placeholder="opcional" />
          </Field>
          <Field label="Dirección" error={errors.address} className="sm:col-span-2">
            <Input {...text('address')} placeholder="opcional" />
          </Field>
        </Section>

        <Section title="Antecedentes">
          <Field label="Tipo de sangre" error={errors.bloodType}>
            <Select {...text('bloodType')}>
              <option value="">Sin registrar</option>
              {BLOOD_TYPES.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Alergias" error={errors.allergies} hint="Si tiene alguna, sale en rojo en la ficha y en las recetas.">
            <AutoTexto campo="allergies" {...auto('allergies')} placeholder="Ej.: penicilina" />
          </Field>
          <Field label="Antecedentes personales" error={errors.personalHistory}>
            <AutoTexto campo="personalHistory" {...auto('personalHistory')} multiline placeholder="Enfermedades, medicación habitual…" />
          </Field>
          <Field label="Antecedentes quirúrgicos" error={errors.surgicalHistory}>
            <AutoTexto campo="surgicalHistory" {...auto('surgicalHistory')} multiline placeholder="Cirugías y año" />
          </Field>
          <Field label="Antecedentes familiares" error={errors.familyHistory} className="sm:col-span-2">
            <AutoTexto campo="familyHistory" {...auto('familyHistory')} multiline placeholder="Ej.: madre con cáncer de mama" />
          </Field>
        </Section>

        <Section
          title="Gineco-obstétricos"
          aside={
            <p className="mb-3 text-xs text-slate-500 dark:text-slate-400">
              Fórmula: <strong className="text-slate-700 dark:text-slate-200">{obstetricFormula({
                gestas: Number(form.gestas) || 0,
                partos: Number(form.partos) || 0,
                abortos: Number(form.abortos) || 0,
                cesareas: Number(form.cesareas) || 0,
              })}</strong>
              {warnings.map((w) => (
                <span key={w} className="mt-1 block text-amber-700 dark:text-amber-300">⚠ {w}</span>
              ))}
            </p>
          }
        >
          <div className="grid grid-cols-4 gap-2 sm:col-span-2">
            {(
              [
                ['gestas', 'Gestas (G)'],
                ['partos', 'Partos (P)'],
                ['abortos', 'Abortos (A)'],
                ['cesareas', 'Cesáreas (C)'],
              ] as const
            ).map(([key, label]) => (
              <Field key={key} label={label} error={errors[key]}>
                <Input type="number" min={0} max={30} inputMode="numeric" {...text(key)} />
              </Field>
            ))}
          </div>
          <Field label="Menarquia (edad)" error={errors.menarche}>
            <Input type="number" min={6} max={25} inputMode="numeric" {...text('menarche')} />
          </Field>
          <Field label="Ciclos menstruales" error={errors.cycles}>
            <AutoTexto campo="cycles" {...auto('cycles')} entero placeholder="Ej.: 28/5 regulares" maxLength={100} />
          </Field>
          <Field label="Método anticonceptivo" error={errors.contraception}>
            <AutoTexto campo="contraception" {...auto('contraception')} placeholder="Ej.: DIU de cobre" maxLength={200} />
          </Field>
          <Field label="Último Papanicolaou" error={errors.lastPap}>
            <Input type="date" max={today} {...text('lastPap')} />
          </Field>
          <Field label="FUM (fecha de última menstruación)" error={errors.fum}>
            <Input type="date" max={today} {...text('fum')} />
          </Field>
          <Field label="FPP corregida por ecografía" error={errors.fppUltrasound} hint="Opcional: si la registras, manda sobre la FUM.">
            <Input type="date" {...text('fppUltrasound')} />
          </Field>
          <div className="sm:col-span-2">
            <Checkbox label="Embarazo en curso" checked={form.pregnant as boolean} onChange={set('pregnant')} hint="Calcula la FPP y las semanas de gestación automáticamente." />
            {form.pregnant && (
              <div className="mt-3 flex items-start gap-3 rounded-xl bg-blush-50 p-3 text-sm text-slate-700 dark:bg-blush-500/10 dark:text-slate-200">
                <Baby className="mt-0.5 h-5 w-5 shrink-0 text-blush-500" aria-hidden />
                {pregnancy ? (
                  <p>
                    <strong>
                      {pregnancy.weeks} semanas {pregnancy.days} días
                    </strong>{' '}
                    ({pregnancy.trimester}.º trimestre) · FPP <strong>{formatDateShort(pregnancy.fpp)}</strong> · según{' '}
                    {pregnancy.source === 'ECO' ? 'ecografía' : 'FUM'}
                  </p>
                ) : (
                  <p>Registra la FUM o la FPP por ecografía para calcular la edad gestacional.</p>
                )}
              </div>
            )}
          </div>
        </Section>

        <Field label="Notas" error={errors.notes}>
          <Textarea {...text('notes')} rows={2} />
        </Field>
      </form>
    </Modal>
  );
}
