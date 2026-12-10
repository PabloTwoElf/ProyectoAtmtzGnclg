/**
 * Cálculos gineco-obstétricos. Funciones puras: sirven en el servidor y en el navegador.
 * Las fechas van como "YYYY-MM-DD" (calendario de Ambato).
 */
import { addDays } from '../schedule';

const DAY_MS = 24 * 60 * 60 * 1000;
/** Duración de un embarazo a término desde la FUM (regla de Naegele: FUM + 280 días). */
export const PREGNANCY_DAYS = 280;
/** Pasadas 45 semanas desde la FUM ya no se considera un embarazo en curso. */
const MAX_GESTATION_DAYS = 45 * 7;

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export function isIsoDate(value: unknown): value is string {
  return typeof value === 'string' && DATE_RE.test(value) && !Number.isNaN(Date.parse(`${value}T12:00:00Z`));
}

/** Días de `from` a `to` (puede ser negativo). */
export function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T12:00:00Z`) - Date.parse(`${from}T12:00:00Z`)) / DAY_MS);
}

/** Fecha probable de parto por regla de Naegele (FUM + 280 días). */
export function fppFromFum(fum: string): string {
  return addDays(fum, PREGNANCY_DAYS);
}

export interface GestationalAge {
  weeks: number;
  days: number;
  totalDays: number;
}

/** Edad gestacional en `onDate` a partir de la FUM. null si la fecha no tiene sentido. */
export function gestationalAgeFromFum(fum: string, onDate: string): GestationalAge | null {
  if (!isIsoDate(fum) || !isIsoDate(onDate)) return null;
  const totalDays = daysBetween(fum, onDate);
  if (totalDays < 0 || totalDays > MAX_GESTATION_DAYS) return null;
  return { weeks: Math.floor(totalDays / 7), days: totalDays % 7, totalDays };
}

/** Edad gestacional a partir de una FPP (por ejemplo, la corregida por ecografía). */
export function gestationalAgeFromFpp(fpp: string, onDate: string): GestationalAge | null {
  if (!isIsoDate(fpp) || !isIsoDate(onDate)) return null;
  const totalDays = PREGNANCY_DAYS - daysBetween(onDate, fpp);
  if (totalDays < 0 || totalDays > MAX_GESTATION_DAYS) return null;
  return { weeks: Math.floor(totalDays / 7), days: totalDays % 7, totalDays };
}

export interface PregnancyStatus extends GestationalAge {
  fpp: string;
  /** Origen del cálculo: FUM o FPP corregida por ecografía */
  source: 'FUM' | 'ECO';
  trimester: 1 | 2 | 3;
  daysToDue: number;
}

/**
 * Estado del embarazo actual. Si hay FPP por ecografía, manda esa; si no, la FUM.
 * Devuelve null si la paciente no está marcada como embarazada o faltan datos.
 */
export function pregnancyStatus(
  patient: { pregnant: boolean; fum: string | null; fppUltrasound: string | null },
  today: string
): PregnancyStatus | null {
  if (!patient.pregnant) return null;

  let fpp: string | null = null;
  let age: GestationalAge | null = null;
  let source: 'FUM' | 'ECO' = 'FUM';

  if (patient.fppUltrasound && isIsoDate(patient.fppUltrasound)) {
    fpp = patient.fppUltrasound;
    age = gestationalAgeFromFpp(fpp, today);
    source = 'ECO';
  } else if (patient.fum && isIsoDate(patient.fum)) {
    fpp = fppFromFum(patient.fum);
    age = gestationalAgeFromFum(patient.fum, today);
  }
  if (!fpp || !age) return null;

  const trimester: 1 | 2 | 3 = age.weeks < 14 ? 1 : age.weeks < 28 ? 2 : 3;
  return { ...age, fpp, source, trimester, daysToDue: daysBetween(today, fpp) };
}

/** "G3 P1 A1 C1" */
export function obstetricFormula(p: { gestas: number; partos: number; abortos: number; cesareas: number }): string {
  return `G${p.gestas ?? 0} P${p.partos ?? 0} A${p.abortos ?? 0} C${p.cesareas ?? 0}`;
}

/** Avisos (no errores): los embarazos múltiples pueden explicar algunas diferencias. */
export function obstetricWarnings(p: {
  gestas: number;
  partos: number;
  abortos: number;
  cesareas: number;
  pregnant: boolean;
}): string[] {
  const warnings: string[] = [];
  const ended = (p.partos ?? 0) + (p.abortos ?? 0) + (p.cesareas ?? 0);
  const current = p.pregnant ? 1 : 0;
  if (ended + current > (p.gestas ?? 0)) {
    warnings.push('Partos + abortos + cesáreas (+ embarazo actual) suman más que las gestas.');
  }
  if (p.pregnant && (p.gestas ?? 0) === 0) {
    warnings.push('Está marcada como embarazada pero tiene 0 gestas.');
  }
  return warnings;
}

/** Edad en años cumplidos a `today`. */
export function ageFrom(birthDate: string | null | undefined, today: string): number | null {
  if (!birthDate || !isIsoDate(birthDate)) return null;
  const [by, bm, bd] = birthDate.split('-').map(Number);
  const [ty, tm, td] = today.split('-').map(Number);
  let age = ty - by;
  if (tm < bm || (tm === bm && td < bd)) age -= 1;
  return age >= 0 && age < 130 ? age : null;
}

/** Índice de masa corporal (kg/m²) con un decimal. */
export function bmi(weightKg: number | null | undefined, heightCm: number | null | undefined): number | null {
  if (!weightKg || !heightCm || weightKg <= 0 || heightCm <= 0) return null;
  const meters = heightCm / 100;
  return Math.round((weightKg / (meters * meters)) * 10) / 10;
}
