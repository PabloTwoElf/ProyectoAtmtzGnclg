import { describe, expect, it } from 'vitest';
import {
  ageFrom,
  bmi,
  fppFromFum,
  gestationalAgeFromFpp,
  gestationalAgeFromFum,
  obstetricFormula,
  obstetricWarnings,
  pregnancyStatus,
} from './obstetrics';

describe('cálculos obstétricos', () => {
  it('FPP por regla de Naegele (FUM + 280 días)', () => {
    expect(fppFromFum('2026-01-01')).toBe('2026-10-08');
    expect(fppFromFum('2026-03-05')).toBe('2026-12-10');
    expect(fppFromFum('2024-05-20')).toBe('2025-02-24');
  });

  it('semanas de gestación desde la FUM', () => {
    expect(gestationalAgeFromFum('2026-03-05', '2026-12-10')).toEqual({ weeks: 40, days: 0, totalDays: 280 });
    expect(gestationalAgeFromFum('2026-03-05', '2026-06-04')).toEqual({ weeks: 13, days: 0, totalDays: 91 });
    expect(gestationalAgeFromFum('2026-03-05', '2026-03-15')).toEqual({ weeks: 1, days: 3, totalDays: 10 });
    expect(gestationalAgeFromFum('2026-03-05', '2026-03-01')).toBeNull();
    expect(gestationalAgeFromFum('2025-01-01', '2026-12-10')).toBeNull();
  });

  it('semanas desde una FPP por ecografía', () => {
    expect(gestationalAgeFromFpp('2026-12-10', '2026-12-10')).toEqual({ weeks: 40, days: 0, totalDays: 280 });
    expect(gestationalAgeFromFpp('2027-02-04', '2026-12-10')).toEqual({ weeks: 32, days: 0, totalDays: 224 });
  });

  it('estado del embarazo: prioriza la FPP por ecografía', () => {
    const fum = pregnancyStatus({ pregnant: true, fum: '2026-06-01', fppUltrasound: null }, '2026-12-10');
    expect(fum).toMatchObject({ fpp: '2027-03-08', weeks: 27, days: 3, source: 'FUM', trimester: 2 });
    const eco = pregnancyStatus({ pregnant: true, fum: '2026-06-01', fppUltrasound: '2027-03-01' }, '2026-12-10');
    expect(eco).toMatchObject({ fpp: '2027-03-01', weeks: 28, days: 3, source: 'ECO', trimester: 3, daysToDue: 81 });
    expect(pregnancyStatus({ pregnant: false, fum: '2026-06-01', fppUltrasound: null }, '2026-12-10')).toBeNull();
  });

  it('fórmula obstétrica y avisos', () => {
    expect(obstetricFormula({ gestas: 3, partos: 1, abortos: 1, cesareas: 1 })).toBe('G3 P1 A1 C1');
    expect(obstetricWarnings({ gestas: 3, partos: 1, abortos: 1, cesareas: 1, pregnant: false })).toEqual([]);
    expect(obstetricWarnings({ gestas: 2, partos: 1, abortos: 1, cesareas: 0, pregnant: true })).toHaveLength(1);
  });

  it('edad e IMC', () => {
    expect(ageFrom('1990-12-11', '2026-12-10')).toBe(35);
    expect(ageFrom('1990-12-10', '2026-12-10')).toBe(36);
    expect(ageFrom(null, '2026-12-10')).toBeNull();
    expect(bmi(60, 160)).toBe(23.4);
    expect(bmi(null, 160)).toBeNull();
  });
});
