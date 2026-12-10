'use client';

/** Agendar una cita desde el panel: paciente existente o nueva, motivo, día y hora. */
import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { TriangleAlert, UserPlus, Users } from 'lucide-react';
import { ApiError, api, fieldErrors } from '../api';
import { PatientPicker, type PickedPatient } from '../PatientPicker';
import { Button, Field, Input, Modal, Notice, Select, Tabs, Textarea, cx, useToast } from '../ui';
import { clinicIso, formatTime, minutesOf, todayInClinic } from '@/lib/schedule';
import type { AgendaItem, Service } from '@/lib/medical/types';

export interface NewAppointmentDefaults {
  date?: string;
  /** "HH:MM" */
  time?: string;
  patient?: PickedPatient | null;
}

export function NewAppointmentModal({
  open,
  defaults,
  onClose,
  onCreated,
}: {
  open: boolean;
  defaults?: NewAppointmentDefaults;
  onClose: () => void;
  onCreated: (appointment: AgendaItem) => void;
}) {
  const toast = useToast();
  const [services, setServices] = useState<Service[]>([]);
  const [mode, setMode] = useState<'existing' | 'new'>('existing');
  const [patient, setPatient] = useState<PickedPatient | null>(null);
  const [quick, setQuick] = useState({ idType: 'CEDULA', cedula: '', firstName: '', lastName: '', phone: '' });
  const [serviceId, setServiceId] = useState('');
  const [date, setDate] = useState(todayInClinic());
  const [time, setTime] = useState('');
  const [customTime, setCustomTime] = useState(false);
  const [slots, setSlots] = useState<string[] | null>(null);
  const [status, setStatus] = useState<'CONFIRMED' | 'PENDING'>('CONFIRMED');
  const [notes, setNotes] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState('');
  const [overlap, setOverlap] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  // Reinicia el formulario cada vez que se abre
  useEffect(() => {
    if (!open) return;
    setMode('existing');
    setPatient(defaults?.patient ?? null);
    setQuick({ idType: 'CEDULA', cedula: '', firstName: '', lastName: '', phone: '' });
    setDate(defaults?.date ?? todayInClinic());
    setTime(defaults?.time ?? '');
    setCustomTime(false);
    setStatus('CONFIRMED');
    setNotes('');
    setErrors({});
    setError('');
    setOverlap(null);
  }, [open, defaults]);

  useEffect(() => {
    if (!open || services.length) return;
    api<{ services: Service[] }>('/api/admin/services')
      .then(({ services }) => {
        const active = services.filter((s) => s.isActive);
        setServices(active);
        setServiceId((current) => current || active[0]?.id || '');
      })
      .catch((err: Error) => setError(err.message));
  }, [open, services.length]);

  useEffect(() => {
    if (!open || !serviceId || !date) return;
    let cancelled = false;
    setSlots(null);
    api<{ slots: string[] }>(`/api/admin/slots?date=${date}&serviceId=${serviceId}`)
      .then((data) => !cancelled && setSlots(data.slots))
      .catch(() => !cancelled && setSlots([]));
    return () => {
      cancelled = true;
    };
  }, [open, serviceId, date]);

  const slotTimes = useMemo(() => (slots ?? []).map((iso) => formatTime(iso)), [slots]);

  // Si la hora sugerida no es un turno libre, se muestra como "otra hora"
  useEffect(() => {
    if (slots && time && !slotTimes.includes(time)) setCustomTime(true);
  }, [slots, slotTimes, time]);

  async function submit(event: FormEvent | null, force = false) {
    event?.preventDefault();
    setError('');
    setErrors({});
    if (mode === 'existing' && !patient) {
      setErrors({ patientId: 'Elige una paciente' });
      return;
    }
    if (!time) {
      setErrors({ time: 'Elige la hora' });
      return;
    }
    setSaving(true);
    try {
      const { appointment } = await api<{ appointment: AgendaItem }>('/api/admin/appointments', {
        body: {
          ...(mode === 'existing' ? { patientId: patient!.id } : { newPatient: quick }),
          serviceId,
          startAt: clinicIso(date, minutesOf(time)),
          status,
          notes,
          force,
        },
      });
      toast('Cita agendada');
      onCreated(appointment);
    } catch (err) {
      if (err instanceof ApiError && err.status === 409 && err.data.overlap) {
        setOverlap(err.message);
      } else {
        // Los errores de la paciente nueva llegan agrupados en "newPatient": se muestran en el aviso de arriba
        setErrors(fieldErrors(err));
        setError((err as Error).message);
      }
    } finally {
      setSaving(false);
    }
  }

  const today = todayInClinic();

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Nueva cita"
      subtitle="Se guarda en la agenda; luego puedes enviar la confirmación por WhatsApp."
      size="lg"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancelar
          </Button>
          <Button type="submit" form="new-appointment" loading={saving}>
            Agendar cita
          </Button>
        </>
      }
    >
      <form id="new-appointment" onSubmit={(e) => submit(e)} className="space-y-5">
        {error && !overlap && <Notice tone="error">{error}</Notice>}
        {overlap && (
          <Notice tone="warning">
            <p className="font-semibold">{overlap}</p>
            <p className="mt-0.5">¿Quieres agendarla de todos modos (sobrecupo)?</p>
            <div className="mt-2 flex gap-2">
              <Button size="sm" variant="primary" icon={TriangleAlert} loading={saving} onClick={() => submit(null, true)}>
                Agendar igual
              </Button>
              <Button size="sm" variant="ghost" onClick={() => setOverlap(null)}>
                Elegir otra hora
              </Button>
            </div>
          </Notice>
        )}

        {/* Paciente */}
        <div>
          <Tabs
            value={mode}
            onChange={(m) => setMode(m)}
            tabs={[
              { id: 'existing', label: 'Paciente registrada', icon: Users },
              { id: 'new', label: 'Paciente nueva', icon: UserPlus },
            ]}
            className="mb-3"
          />
          {mode === 'existing' ? (
            <Field label="Paciente" error={errors.patientId}>
              <PatientPicker value={patient} onChange={setPatient} />
            </Field>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Cédula" required error={errors['newPatient.cedula'] || errors.cedula}>
                <div className="flex gap-2">
                  <Select
                    value={quick.idType}
                    onChange={(e) => setQuick({ ...quick, idType: e.target.value })}
                    className="w-28 shrink-0"
                    aria-label="Tipo de documento"
                  >
                    <option value="CEDULA">Cédula</option>
                    <option value="PASAPORTE">Pasaporte</option>
                  </Select>
                  <Input
                    value={quick.cedula}
                    onChange={(e) => setQuick({ ...quick, cedula: e.target.value })}
                    inputMode={quick.idType === 'CEDULA' ? 'numeric' : 'text'}
                    maxLength={20}
                    required
                  />
                </div>
              </Field>
              <Field label="WhatsApp" required error={errors['newPatient.phone'] || errors.phone}>
                <Input value={quick.phone} onChange={(e) => setQuick({ ...quick, phone: e.target.value })} inputMode="tel" placeholder="099 123 4567" required />
              </Field>
              <Field label="Nombres" required error={errors['newPatient.firstName'] || errors.firstName}>
                <Input value={quick.firstName} onChange={(e) => setQuick({ ...quick, firstName: e.target.value })} required />
              </Field>
              <Field label="Apellidos" required error={errors['newPatient.lastName'] || errors.lastName}>
                <Input value={quick.lastName} onChange={(e) => setQuick({ ...quick, lastName: e.target.value })} required />
              </Field>
              <p className="text-xs text-slate-500 dark:text-slate-400 sm:col-span-2">
                Si la cédula ya está registrada, la cita se asigna a esa paciente. Completa el resto de su historia después.
              </p>
            </div>
          )}
        </div>

        {/* Motivo, día y hora */}
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Motivo de la consulta" required error={errors.serviceId}>
            <Select value={serviceId} onChange={(e) => setServiceId(e.target.value)} required>
              {services.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} ({s.durationMinutes} min)
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Fecha" required>
            <Input
              type="date"
              value={date}
              min={today}
              onChange={(e) => {
                setDate(e.target.value);
                setTime('');
                setCustomTime(false);
              }}
              required
            />
          </Field>
        </div>

        <Field label="Hora" required error={errors.time}>
          {slots === null ? (
            <p className="py-2 text-sm text-slate-500">Buscando horarios libres…</p>
          ) : (
            <div className="space-y-2.5">
              {slotTimes.length === 0 ? (
                <p className="rounded-xl bg-slate-50 px-3 py-2.5 text-sm text-slate-600 dark:bg-slate-800/60 dark:text-slate-300">
                  No hay turnos libres en el horario de atención de ese día. Puedes poner otra hora.
                </p>
              ) : (
                <div className="flex flex-wrap gap-1.5">
                  {slotTimes.map((t) => (
                    <button
                      key={t}
                      type="button"
                      onClick={() => {
                        setTime(t);
                        setCustomTime(false);
                      }}
                      className={cx(
                        'h-9 rounded-lg border px-3 text-sm font-semibold tabular-nums transition',
                        time === t && !customTime
                          ? 'border-brand-600 bg-brand-600 text-white dark:border-brand-500 dark:bg-brand-500'
                          : 'border-slate-200 text-slate-700 hover:border-brand-400 hover:text-brand-700 dark:border-slate-700 dark:text-slate-200 dark:hover:border-brand-400'
                      )}
                    >
                      {t}
                    </button>
                  ))}
                </div>
              )}
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setCustomTime((v) => !v)}
                  className="text-xs font-semibold text-brand-600 underline-offset-2 hover:underline dark:text-brand-300"
                >
                  {customTime ? 'Usar un turno libre' : 'Otra hora (fuera del horario o sobrecupo)'}
                </button>
                {customTime && (
                  <Input type="time" value={time} step={300} onChange={(e) => setTime(e.target.value)} className="w-32" />
                )}
              </div>
            </div>
          )}
        </Field>

        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Estado">
            <Select value={status} onChange={(e) => setStatus(e.target.value as 'CONFIRMED' | 'PENDING')}>
              <option value="CONFIRMED">Confirmada</option>
              <option value="PENDING">Pendiente (por confirmar)</option>
            </Select>
          </Field>
          <Field label="Notas" hint="Opcional">
            <Textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={1} placeholder="Ej.: control de 20 semanas" />
          </Field>
        </div>
      </form>
    </Modal>
  );
}
