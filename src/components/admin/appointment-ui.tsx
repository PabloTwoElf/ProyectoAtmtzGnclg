'use client';

/** Piezas de la agenda que se repiten en varias pantallas (estado de la cita, botón de WhatsApp). */
import { MessageCircle } from 'lucide-react';
import { STATUS_LABEL, type AgendaItem, type AppointmentStatus } from '@/lib/medical/types';
import { appointmentMessage, waLink } from '@/lib/medical/whatsapp';
import { Badge, buttonClass, cx, type Tone } from './ui';

export const STATUS_TONE: Record<AppointmentStatus, Tone> = {
  PENDING: 'amber',
  CONFIRMED: 'purple',
  COMPLETED: 'green',
  CANCELLED: 'gray',
  AWAITING_TRANSFER: 'blue',
  EXPIRED: 'gray',
};

/** Colores de los bloques del calendario por estado. */
export const STATUS_BLOCK: Record<AppointmentStatus, string> = {
  PENDING:
    'border-l-amber-500 bg-amber-50 text-amber-950 hover:bg-amber-100 dark:bg-amber-500/15 dark:text-amber-50 dark:hover:bg-amber-500/25',
  CONFIRMED:
    'border-l-brand-500 bg-brand-50 text-brand-900 hover:bg-brand-100 dark:bg-brand-500/20 dark:text-brand-50 dark:hover:bg-brand-500/30',
  COMPLETED:
    'border-l-emerald-500 bg-emerald-50 text-emerald-950 hover:bg-emerald-100 dark:bg-emerald-500/15 dark:text-emerald-50 dark:hover:bg-emerald-500/25',
  CANCELLED:
    'border-l-slate-400 bg-slate-100 text-slate-500 line-through hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-400 dark:hover:bg-slate-700',
  AWAITING_TRANSFER:
    'border-l-sky-500 bg-sky-50 text-sky-950 hover:bg-sky-100 dark:bg-sky-500/15 dark:text-sky-50 dark:hover:bg-sky-500/25',
  EXPIRED: 'border-l-slate-400 bg-slate-100 text-slate-500 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-400',
};

export function StatusBadge({ status }: { status: AppointmentStatus }) {
  return <Badge tone={STATUS_TONE[status]}>{STATUS_LABEL[status]}</Badge>;
}

/** Botón que abre WhatsApp con el mensaje de confirmación o recordatorio ya escrito. */
export function WhatsAppButton({
  appointment,
  size = 'sm',
  label,
  className,
}: {
  appointment: AgendaItem;
  size?: 'sm' | 'md' | 'icon';
  label?: string;
  className?: string;
}) {
  const href = waLink(appointment.patientPhone, appointmentMessage(appointment));
  if (!href) return null;
  const text = label ?? (appointment.status === 'PENDING' ? 'Confirmar' : 'Recordar');
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className={buttonClass('whatsapp', size, cx(size === 'icon' && 'h-8 w-8', className))}
      title={`${text} por WhatsApp`}
      aria-label={`${text} por WhatsApp a ${appointment.patientName}`}
    >
      <MessageCircle className="h-4 w-4" aria-hidden />
      {size !== 'icon' && text}
    </a>
  );
}
