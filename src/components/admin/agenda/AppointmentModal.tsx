'use client';

/** Detalle de una cita: estado, WhatsApp, notas y accesos a la historia clínica. */
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Ban, CalendarCheck2, CheckCheck, Clock, FileHeart, IdCard, Phone, RotateCcw, Stethoscope } from 'lucide-react';
import { api } from '../api';
import { useSesion } from '../sesion';
import { StatusBadge, WhatsAppButton } from '../appointment-ui';
import { Button, ButtonLink, Field, Modal, Notice, Textarea, useToast } from '../ui';
import { capitalizeFirst, formatDateLong, formatTime } from '@/lib/schedule';
import type { AgendaItem, AppointmentStatus } from '@/lib/medical/types';

export function AppointmentModal({
  appointment,
  onClose,
  onChanged,
}: {
  appointment: AgendaItem | null;
  onClose: () => void;
  onChanged: (appointment: AgendaItem) => void;
}) {
  const toast = useToast();
  const clinica = useSesion().puede('clinica');
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [notes, setNotes] = useState('');

  useEffect(() => {
    setNotes(appointment?.notes ?? '');
    setError('');
  }, [appointment]);

  if (!appointment) return null;
  const apt = appointment;

  async function patch(body: { status?: AppointmentStatus; notes?: string }, key: string, message: string) {
    setBusy(key);
    setError('');
    try {
      const { appointment: updated } = await api<{ appointment: AgendaItem }>(`/api/admin/appointments/${apt.id}`, {
        method: 'PATCH',
        body,
      });
      onChanged(updated);
      toast(message);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(null);
    }
  }

  const isOpen = apt.status === 'PENDING' || apt.status === 'CONFIRMED' || apt.status === 'AWAITING_TRANSFER';

  return (
    <Modal
      open
      onClose={onClose}
      title={apt.patientName}
      subtitle={apt.serviceName ?? 'Consulta'}
      footer={
        <>
          <ButtonLink href={`/admin/pacientes/${apt.patientId}`} variant="outline" icon={FileHeart}>
            {clinica ? 'Historia clínica' : 'Ficha de la paciente'}
          </ButtonLink>
          {apt.status !== 'CANCELLED' && clinica && (
            <ButtonLink href={`/admin/pacientes/${apt.patientId}?evolucion=1&cita=${apt.id}`} icon={Stethoscope}>
              Registrar consulta
            </ButtonLink>
          )}
        </>
      }
    >
      <div className="space-y-4">
        {error && <Notice tone="error">{error}</Notice>}

        <div className="flex flex-wrap items-center gap-2">
          <StatusBadge status={apt.status} />
          {apt.paymentMethod && apt.paymentMethod !== 'EN_CONSULTORIO' && (
            <span className="text-xs text-slate-500 dark:text-slate-400">Pago: {apt.paymentMethod.toLowerCase()}</span>
          )}
        </div>

        <dl className="grid gap-3 text-sm sm:grid-cols-2">
          <div className="flex items-start gap-2.5">
            <Clock className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" aria-hidden />
            <div>
              <dt className="sr-only">Fecha y hora</dt>
              <dd className="font-medium text-slate-800 dark:text-slate-100">{capitalizeFirst(formatDateLong(apt.clinicDate))}</dd>
              <dd className="text-slate-500 dark:text-slate-400">
                {formatTime(apt.startAt)} – {formatTime(apt.endAt)}
              </dd>
            </div>
          </div>
          <div className="flex items-start gap-2.5">
            <Phone className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" aria-hidden />
            <div>
              <dt className="sr-only">WhatsApp</dt>
              <dd className="font-medium text-slate-800 dark:text-slate-100">
                {apt.patientPhone ? <a href={`tel:${apt.patientPhone}`}>{apt.patientPhone}</a> : 'Sin teléfono'}
              </dd>
              {apt.patientCedula && (
                <dd className="flex items-center gap-1 text-slate-500 dark:text-slate-400">
                  <IdCard className="h-3.5 w-3.5" aria-hidden /> {apt.patientCedula}
                </dd>
              )}
            </div>
          </div>
        </dl>

        {/* WhatsApp */}
        {isOpen && apt.patientPhone && (
          <div className="rounded-xl bg-emerald-50 p-3 dark:bg-emerald-500/10">
            <p className="mb-2 text-xs font-medium text-emerald-900 dark:text-emerald-100">
              {apt.status === 'PENDING'
                ? 'Envíale la confirmación: se abre WhatsApp con el mensaje escrito.'
                : 'Envíale un recordatorio: se abre WhatsApp con la fecha, hora y dirección.'}
            </p>
            <div className="flex flex-wrap gap-2">
              <WhatsAppButton appointment={apt} size="md" label={apt.status === 'PENDING' ? 'Pedir confirmación' : 'Enviar recordatorio'} />
            </div>
          </div>
        )}

        {/* Estado */}
        <div>
          <p className="mb-2 text-sm font-medium text-slate-700 dark:text-slate-300">Cambiar estado</p>
          <div className="flex flex-wrap gap-2">
            {apt.status !== 'CONFIRMED' && apt.status !== 'COMPLETED' && (
              <Button variant="outline" size="sm" icon={CalendarCheck2} loading={busy === 'CONFIRMED'} onClick={() => patch({ status: 'CONFIRMED' }, 'CONFIRMED', 'Cita confirmada')}>
                Confirmada
              </Button>
            )}
            {apt.status !== 'COMPLETED' && apt.status !== 'CANCELLED' && (
              <Button variant="outline" size="sm" icon={CheckCheck} loading={busy === 'COMPLETED'} onClick={() => patch({ status: 'COMPLETED' }, 'COMPLETED', 'Cita marcada como atendida')}>
                Atendida
              </Button>
            )}
            {apt.status !== 'PENDING' && (
              <Button variant="outline" size="sm" icon={RotateCcw} loading={busy === 'PENDING'} onClick={() => patch({ status: 'PENDING' }, 'PENDING', 'Cita vuelta a pendiente')}>
                Pendiente
              </Button>
            )}
            {apt.status !== 'CANCELLED' && (
              <Button
                variant="ghost"
                size="sm"
                icon={Ban}
                loading={busy === 'CANCELLED'}
                className="text-red-600 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-500/10"
                onClick={() => {
                  if (window.confirm(`¿Cancelar la cita de ${apt.patientName}? El horario quedará libre.`)) {
                    patch({ status: 'CANCELLED' }, 'CANCELLED', 'Cita cancelada');
                  }
                }}
              >
                Cancelar cita
              </Button>
            )}
          </div>
        </div>

        {/* Notas */}
        <Field label="Notas internas" hint="Solo las ve el personal del consultorio.">
          <Textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={2} placeholder="Ej.: viene con exámenes de sangre" />
        </Field>
        {notes !== (apt.notes ?? '') && (
          <div className="-mt-2 flex justify-end">
            <Button size="sm" loading={busy === 'notes'} onClick={() => patch({ notes }, 'notes', 'Notas guardadas')}>
              Guardar notas
            </Button>
          </div>
        )}

        <p className="text-xs text-slate-400">
          ¿Datos de la paciente? <Link href={`/admin/pacientes/${apt.patientId}`} className="underline">Abrir su ficha</Link>
        </p>
      </div>
    </Modal>
  );
}
