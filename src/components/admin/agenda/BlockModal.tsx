'use client';

/** Bloquear un horario o un día completo (cirugía, congreso, vacaciones). */
import { useEffect, useState, type FormEvent } from 'react';
import { api } from '../api';
import { Button, Checkbox, Field, Input, Modal, Notice, useToast } from '../ui';
import { todayInClinic } from '@/lib/schedule';

export function BlockModal({
  open,
  defaultDate,
  onClose,
  onCreated,
}: {
  open: boolean;
  defaultDate?: string;
  onClose: () => void;
  onCreated: () => void;
}) {
  const toast = useToast();
  const [date, setDate] = useState(todayInClinic());
  const [allDay, setAllDay] = useState(false);
  const [start, setStart] = useState('16:00');
  const [end, setEnd] = useState('18:00');
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setDate(defaultDate ?? todayInClinic());
    setAllDay(false);
    setReason('');
    setError('');
  }, [open, defaultDate]);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setSaving(true);
    setError('');
    try {
      await api('/api/admin/blocks', { body: allDay ? { date, reason } : { date, start, end, reason } });
      toast('Horario bloqueado');
      onCreated();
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
      title="Bloquear horario"
      subtitle="Las pacientes no podrán reservar en ese tiempo desde la web."
      size="sm"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancelar
          </Button>
          <Button type="submit" form="block-form" loading={saving}>
            Bloquear
          </Button>
        </>
      }
    >
      <form id="block-form" onSubmit={submit} className="space-y-4">
        {error && <Notice tone="error">{error}</Notice>}
        <Field label="Día" required>
          <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} required />
        </Field>
        <Checkbox label="Todo el día" checked={allDay} onChange={setAllDay} />
        {!allDay && (
          <div className="grid grid-cols-2 gap-3">
            <Field label="Desde" required>
              <Input type="time" value={start} step={900} onChange={(e) => setStart(e.target.value)} required />
            </Field>
            <Field label="Hasta" required>
              <Input type="time" value={end} step={900} onChange={(e) => setEnd(e.target.value)} required />
            </Field>
          </div>
        )}
        <Field label="Motivo" hint="Opcional. Solo lo ve el consultorio.">
          <Input value={reason} onChange={(e) => setReason(e.target.value)} maxLength={200} placeholder="Ej.: cirugía programada" />
        </Field>
      </form>
    </Modal>
  );
}
