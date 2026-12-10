/**
 * Mensajes de WhatsApp listos para enviar desde el panel (se abren en wa.me; el doctor solo pulsa Enviar).
 */
import { HOSPITAL } from '@/constants/links';
import { toWhatsAppNumber } from '../phone';
import { formatDateLong, formatTime } from '../schedule';
import type { AgendaItem } from './types';

const PLACE = `${HOSPITAL.name}, ${HOSPITAL.office} (${HOSPITAL.street}, ${HOSPITAL.city})`;

export function waLink(phone: string | null | undefined, text: string): string | null {
  if (!phone) return null;
  const number = toWhatsAppNumber(phone);
  if (number.length < 9) return null;
  return `https://wa.me/${number}?text=${encodeURIComponent(text)}`;
}

function firstName(name: string) {
  return name.trim().split(/\s+/)[0] ?? '';
}

function when(apt: Pick<AgendaItem, 'clinicDate' | 'startAt'>) {
  return `${formatDateLong(apt.clinicDate)} a las ${formatTime(apt.startAt)}`;
}

/** Para confirmar una cita pendiente. */
export function confirmMessage(apt: Pick<AgendaItem, 'patientName' | 'serviceName' | 'clinicDate' | 'startAt'>): string {
  return `Hola ${firstName(apt.patientName)}, le saluda el consultorio del Dr. Álex Criollo. Tenemos registrada su cita${
    apt.serviceName ? ` de ${apt.serviceName.toLowerCase()}` : ''
  } el ${when(apt)} en ${PLACE}. ¿Nos confirma su asistencia respondiendo este mensaje? ¡Gracias!`;
}

/** Recordatorio de una cita confirmada. */
export function reminderMessage(apt: Pick<AgendaItem, 'patientName' | 'serviceName' | 'clinicDate' | 'startAt'>): string {
  return `Hola ${firstName(apt.patientName)}, le recordamos su cita con el Dr. Álex Criollo el ${when(apt)} en ${PLACE}. Por favor llegue 10 minutos antes. Si no puede asistir, avísenos por este medio. ¡Le esperamos!`;
}

/** Mensaje según el estado de la cita. */
export function appointmentMessage(apt: AgendaItem): string {
  return apt.status === 'PENDING' ? confirmMessage(apt) : reminderMessage(apt);
}
