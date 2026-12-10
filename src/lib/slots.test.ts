import { describe, expect, it } from 'vitest';
import { computeSlots } from './slots';

// Jueves 10 de diciembre de 2026, 09:00 en Ambato
const NOW = Date.parse('2026-12-10T09:00:00-05:00');

describe('turnos libres', () => {
  it('lunes 16:00–20:00 en turnos de 30 minutos', () => {
    const slots = computeSlots({ date: '2026-12-14', durationMinutes: 30, busy: [], nowMs: NOW });
    expect(slots).toHaveLength(8);
    expect(slots[0]).toBe('2026-12-14T16:00:00-05:00');
    expect(slots.at(-1)).toBe('2026-12-14T19:30:00-05:00');
  });

  it('martes tiene dos bloques (mañana y tarde)', () => {
    const slots = computeSlots({ date: '2026-12-15', durationMinutes: 30, busy: [], nowMs: NOW });
    expect(slots).toHaveLength(6 + 8);
  });

  it('quita los horarios ocupados y los que no alcanzan para la duración', () => {
    const busy = [{ start: Date.parse('2026-12-14T17:00:00-05:00'), end: Date.parse('2026-12-14T17:30:00-05:00') }];
    const slots = computeSlots({ date: '2026-12-14', durationMinutes: 45, busy, nowMs: NOW });
    expect(slots).not.toContain('2026-12-14T17:00:00-05:00');
    expect(slots).not.toContain('2026-12-14T16:30:00-05:00');
    expect(slots).not.toContain('2026-12-14T19:30:00-05:00');
    expect(slots).toContain('2026-12-14T19:00:00-05:00');
  });

  it('respeta la anticipación mínima de 2 horas para la web, pero no para el panel', () => {
    const now = Date.parse('2026-12-14T16:10:00-05:00');
    const web = computeSlots({ date: '2026-12-14', durationMinutes: 30, busy: [], nowMs: now });
    const staff = computeSlots({ date: '2026-12-14', durationMinutes: 30, busy: [], nowMs: now, forStaff: true });
    expect(web[0]).toBe('2026-12-14T18:30:00-05:00');
    expect(staff[0]).toBe('2026-12-14T16:30:00-05:00');
  });

  it('jueves, días pasados y feriados no tienen turnos', () => {
    expect(computeSlots({ date: '2026-12-10', durationMinutes: 30, busy: [], nowMs: NOW })).toEqual([]);
    expect(computeSlots({ date: '2026-12-07', durationMinutes: 30, busy: [], nowMs: NOW })).toEqual([]);
    expect(computeSlots({ date: '2026-12-25', durationMinutes: 30, busy: [], nowMs: NOW })).toEqual([]);
  });
});
