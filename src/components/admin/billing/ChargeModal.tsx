'use client';

/** Registrar o editar un cobro, con datos de facturación opcionales (para la pre-factura y el SRI). */
import { useEffect, useState, type FormEvent } from 'react';
import { api, fieldErrors } from '../api';
import { PatientPicker, type PickedPatient } from '../PatientPicker';
import { Button, Checkbox, Field, Input, Modal, Notice, Select, Textarea, cx, useToast } from '../ui';
import { formatUsd } from '@/lib/medical/format';
import { todayInClinic } from '@/lib/schedule';
import {
  BUYER_ID_LABEL,
  PAYMENT_METHOD_LABEL,
  type BillingData,
  type BuyerIdType,
  type Charge,
  type ChargeStatus,
  type Patient,
  type PaymentMethod,
  type Service,
} from '@/lib/medical/types';

const emptyBilling = (): BillingData => ({ idType: 'CONSUMIDOR_FINAL', idNumber: '', name: '', address: null, email: null, phone: null });

function billingFromPatient(p: Patient): BillingData {
  return {
    idType: p.idType === 'PASAPORTE' ? 'PASAPORTE' : 'CEDULA',
    idNumber: p.cedula,
    name: `${p.firstName} ${p.lastName}`.toUpperCase(),
    address: p.address,
    email: p.email,
    phone: p.phone,
  };
}

/** Solo los datos de facturación (para un cobro ya registrado). */
export function BillingFields({
  billing,
  onChange,
  errors,
}: {
  billing: BillingData;
  onChange: (billing: BillingData) => void;
  errors: Record<string, string>;
}) {
  const set = (patch: Partial<BillingData>) => onChange({ ...billing, ...patch });
  const final = billing.idType === 'CONSUMIDOR_FINAL';
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <Field label="Tipo de identificación">
        <Select value={billing.idType} onChange={(e) => set({ idType: e.target.value as BuyerIdType })}>
          {Object.entries(BUYER_ID_LABEL).map(([k, label]) => (
            <option key={k} value={k}>
              {label}
            </option>
          ))}
        </Select>
      </Field>
      <Field label={billing.idType === 'RUC' ? 'RUC' : billing.idType === 'PASAPORTE' ? 'Pasaporte' : 'Cédula'} error={errors.idNumber}>
        <Input
          value={final ? '9999999999999' : billing.idNumber}
          onChange={(e) => set({ idNumber: e.target.value.trim() })}
          disabled={final}
          inputMode={billing.idType === 'PASAPORTE' ? 'text' : 'numeric'}
          maxLength={20}
        />
      </Field>
      <Field label="Nombre o razón social" error={errors.name} className="sm:col-span-2">
        <Input value={final ? 'CONSUMIDOR FINAL' : billing.name} onChange={(e) => set({ name: e.target.value })} disabled={final} />
      </Field>
      {!final && (
        <>
          <Field label="Dirección" className="sm:col-span-2">
            <Input value={billing.address ?? ''} onChange={(e) => set({ address: e.target.value || null })} />
          </Field>
          <Field label="Correo" error={errors.email} hint="Aquí llegará la factura electrónica.">
            <Input type="email" value={billing.email ?? ''} onChange={(e) => set({ email: e.target.value || null })} />
          </Field>
          <Field label="Teléfono">
            <Input value={billing.phone ?? ''} onChange={(e) => set({ phone: e.target.value || null })} inputMode="tel" />
          </Field>
        </>
      )}
    </div>
  );
}

export function ChargeModal({
  open,
  charge,
  initialPatientId,
  onClose,
  onSaved,
}: {
  open: boolean;
  charge?: Charge | null;
  initialPatientId?: string | null;
  onClose: () => void;
  onSaved: (charge: Charge) => void;
}) {
  const toast = useToast();
  const [services, setServices] = useState<Service[]>([]);
  const [patient, setPatient] = useState<PickedPatient | null>(null);
  const [concept, setConcept] = useState('');
  const [amount, setAmount] = useState('');
  const [method, setMethod] = useState<PaymentMethod>('EFECTIVO');
  const [status, setStatus] = useState<ChargeStatus>('PAGADO');
  const [chargedOn, setChargedOn] = useState(todayInClinic());
  const [notes, setNotes] = useState('');
  const [withBilling, setWithBilling] = useState(false);
  const [billing, setBilling] = useState<BillingData>(emptyBilling());
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setPatient(charge?.patientId ? { id: charge.patientId, name: charge.patientName ?? 'Paciente', cedula: charge.billing?.idNumber ?? '', phone: null } : null);
    setConcept(charge?.concept ?? '');
    setAmount(charge ? String(charge.amount) : '');
    setMethod(charge?.method ?? 'EFECTIVO');
    setStatus(charge?.status ?? 'PAGADO');
    setChargedOn(charge?.chargedOn ?? todayInClinic());
    setNotes(charge?.notes ?? '');
    setWithBilling(Boolean(charge?.billing));
    setBilling(charge?.billing ?? emptyBilling());
    setErrors({});
    setError('');
    if (!charge && initialPatientId) pickPatient(initialPatientId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, charge, initialPatientId]);

  useEffect(() => {
    if (!open || services.length) return;
    api<{ services: Service[] }>('/api/admin/services')
      .then(({ services }) => setServices(services.filter((s) => s.isActive)))
      .catch(() => undefined);
  }, [open, services.length]);

  /** Al elegir paciente se completan sus datos de facturación (se pueden cambiar). */
  async function pickPatient(id: string) {
    try {
      const { patient: p } = await api<{ patient: Patient }>(`/api/admin/patients/${id}`);
      setPatient({ id: p.id, name: `${p.firstName} ${p.lastName}`, cedula: p.cedula, phone: p.phone });
      setBilling(billingFromPatient(p));
    } catch {
      /* sin datos extra */
    }
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    setSaving(true);
    setError('');
    setErrors({});
    const body = {
      patientId: patient?.id ?? null,
      concept,
      amount,
      method,
      status,
      chargedOn,
      notes,
      billing: withBilling ? billing : null,
    };
    try {
      const result = charge
        ? await api<{ charge: Charge }>(`/api/admin/charges/${charge.id}`, {
            method: 'PATCH',
            body: { concept, amount, method, status, chargedOn, notes, billing: body.billing },
          })
        : await api<{ charge: Charge }>('/api/admin/charges', { body });
      toast(charge ? 'Cobro actualizado' : 'Cobro registrado');
      onSaved(result.charge);
    } catch (err) {
      setErrors(fieldErrors(err));
      setError((err as Error).message);
    } finally {
      setSaving(false);
    }
  }

  const locked = charge?.invoiceStatus === 'AUTORIZADA';

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={charge ? 'Editar cobro' : 'Registrar cobro'}
      size="lg"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancelar
          </Button>
          <Button type="submit" form="charge-form" loading={saving}>
            {charge ? 'Guardar' : 'Registrar cobro'}
          </Button>
        </>
      }
    >
      <form id="charge-form" onSubmit={submit} className="space-y-4" noValidate>
        {error && <Notice tone="error">{error}</Notice>}
        {locked && <Notice tone="info">Este cobro ya tiene factura autorizada: solo puedes cambiar el estado, la fecha y las notas.</Notice>}

        {!charge && (
          <Field label="Paciente" hint="Opcional: déjalo vacío para un cobro sin ficha.">
            <PatientPicker
              value={patient}
              onChange={(p) => {
                setPatient(p);
                if (p) pickPatient(p.id);
              }}
            />
          </Field>
        )}

        <div className="grid gap-3 sm:grid-cols-[1fr_160px]">
          <Field label="Concepto" required error={errors.concept}>
            <Input value={concept} onChange={(e) => setConcept(e.target.value)} list="service-concepts" disabled={locked} placeholder="Ej.: Consulta ginecológica" />
            <datalist id="service-concepts">
              {services.map((s) => (
                <option key={s.id} value={s.name} />
              ))}
            </datalist>
          </Field>
          <Field label="Monto (USD)" required error={errors.amount}>
            <Input value={amount} onChange={(e) => setAmount(e.target.value)} inputMode="decimal" disabled={locked} placeholder="0.00" />
          </Field>
        </div>
        {!locked && services.length > 0 && (
          <div className="-mt-1 flex flex-wrap gap-1.5">
            {services.map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() => {
                  setConcept(s.name);
                  setAmount(String(s.priceUsd));
                }}
                className={cx(
                  'rounded-full border px-2.5 py-1 text-xs font-medium transition',
                  concept === s.name
                    ? 'border-brand-500 bg-brand-50 text-brand-700 dark:bg-brand-500/15 dark:text-brand-200'
                    : 'border-slate-200 text-slate-600 hover:border-brand-300 dark:border-slate-700 dark:text-slate-300'
                )}
              >
                {s.name} · {formatUsd(s.priceUsd)}
              </button>
            ))}
          </div>
        )}

        <div className="grid gap-3 sm:grid-cols-3">
          <Field label="Método de pago">
            <Select value={method} onChange={(e) => setMethod(e.target.value as PaymentMethod)}>
              {Object.entries(PAYMENT_METHOD_LABEL).map(([k, label]) => (
                <option key={k} value={k}>
                  {label}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Estado">
            <Select value={status} onChange={(e) => setStatus(e.target.value as ChargeStatus)}>
              <option value="PAGADO">Pagado</option>
              <option value="PENDIENTE">Pendiente</option>
            </Select>
          </Field>
          <Field label="Fecha" error={errors.chargedOn}>
            <Input type="date" value={chargedOn} onChange={(e) => setChargedOn(e.target.value)} />
          </Field>
        </div>

        <Field label="Notas" hint="Opcional: n.º de transferencia, voucher, etc.">
          <Textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={2} />
        </Field>

        <div className="rounded-2xl border border-slate-200 p-4 dark:border-slate-800">
          <Checkbox
            label="Datos de facturación"
            hint="RUC o cédula, razón social, dirección y correo para la pre-factura y la factura electrónica."
            checked={withBilling}
            onChange={setWithBilling}
          />
          {withBilling && (
            <div className="mt-4">
              {locked ? (
                <p className="text-sm text-slate-600 dark:text-slate-300">
                  {billing.name} · {billing.idNumber}
                </p>
              ) : (
                <BillingFields billing={billing} onChange={setBilling} errors={errors} />
              )}
            </div>
          )}
        </div>
      </form>
    </Modal>
  );
}
