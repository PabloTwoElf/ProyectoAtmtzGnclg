import { describe, expect, it } from 'vitest';
import type { AgendaItem } from '@/lib/medical/types';
import { belongsInGoogle, busyFromEvents, eventFromAppointment, eventIdFor } from './eventos';

const cita: AgendaItem = {
  id: '5E0E1234-ABCD-4000-8000-00000000C0DE',
  patientId: 'p1',
  serviceId: 's1',
  serviceName: 'Control prenatal',
  startAt: '2026-12-15T15:00:00.000Z',
  endAt: '2026-12-15T15:30:00.000Z',
  clinicDate: '2026-12-15',
  status: 'CONFIRMED',
  notes: 'Dato clínico que no debe salir del panel',
  patientName: 'Ana Pérez',
  patientPhone: '+593991234567',
  patientCedula: '1712345678',
  paymentMethod: 'EN_CONSULTORIO',
};

describe('citas → eventos de Google Calendar', () => {
  it('el ID del evento es válido para Google (base32hex) y estable', () => {
    const id = eventIdFor(cita.id);
    expect(id).toMatch(/^[a-v0-9]{5,1024}$/);
    expect(eventIdFor(cita.id.toLowerCase())).toBe(id);
  });

  it('solo las canceladas y vencidas salen del calendario', () => {
    expect(belongsInGoogle('PENDING')).toBe(true);
    expect(belongsInGoogle('CONFIRMED')).toBe(true);
    expect(belongsInGoogle('COMPLETED')).toBe(true);
    expect(belongsInGoogle('AWAITING_TRANSFER')).toBe(true);
    expect(belongsInGoogle('CANCELLED')).toBe(false);
    expect(belongsInGoogle('EXPIRED')).toBe(false);
  });

  it('lleva nombre, servicio, WhatsApp y recordatorio; nada clínico ni la cédula', () => {
    const event = eventFromAppointment(cita, { reminderMinutes: 60, siteUrl: 'https://ginecac.vercel.app' });
    expect(event.summary).toBe('Ana Pérez · Control prenatal');
    expect(event.description).toContain('+593991234567');
    expect(event.description).toContain('https://ginecac.vercel.app/admin/agenda?fecha=2026-12-15');
    expect(JSON.stringify(event)).not.toContain('Dato clínico');
    expect(JSON.stringify(event)).not.toContain('1712345678');
    expect(event.start).toEqual({ dateTime: cita.startAt, timeZone: 'America/Guayaquil' });
    expect(event.reminders).toEqual({ useDefault: false, overrides: [{ method: 'popup', minutes: 60 }] });
    expect(event.extendedProperties.private.gyneacId).toBe(cita.id);
  });

  it('sin recordatorio y marcando las pendientes', () => {
    const event = eventFromAppointment({ ...cita, status: 'PENDING' }, { reminderMinutes: null, siteUrl: 'https://x.test' });
    expect(event.reminders).toEqual({ useDefault: false, overrides: [] });
    expect(event.summary.startsWith('Por confirmar · ')).toBe(true);
  });
});

describe('horas ocupadas en Google', () => {
  it('cuenta los eventos propios ocupados y deja fuera las citas del panel, los "disponible" y los cancelados', () => {
    const busy = busyFromEvents([
      { id: 'a', start: { dateTime: '2026-12-15T14:00:00Z' }, end: { dateTime: '2026-12-15T15:00:00Z' } },
      { id: 'b', transparency: 'transparent', start: { dateTime: '2026-12-15T16:00:00Z' }, end: { dateTime: '2026-12-15T17:00:00Z' } },
      { id: 'c', status: 'cancelled', start: { dateTime: '2026-12-15T18:00:00Z' }, end: { dateTime: '2026-12-15T19:00:00Z' } },
      {
        id: 'd',
        extendedProperties: { private: { gyneacId: 'x' } },
        start: { dateTime: '2026-12-15T20:00:00Z' },
        end: { dateTime: '2026-12-15T21:00:00Z' },
      },
      { id: 'e', start: { date: '2026-12-16' }, end: { date: '2026-12-17' } },
      { id: 'f' },
    ]);
    expect(busy).toEqual([
      { start: Date.parse('2026-12-15T14:00:00Z'), end: Date.parse('2026-12-15T15:00:00Z') },
      // Todo el día, en hora de Ambato
      { start: Date.parse('2026-12-16T00:00:00-05:00'), end: Date.parse('2026-12-17T00:00:00-05:00') },
    ]);
  });
});
