/**
 * Receta sobre la hoja membretada del doctor (A4).
 * Los textos son editables antes de imprimir; la vista previa (HojaPreview) y el PDF (pdf.ts)
 * usan estas mismas medidas, en milímetros, para que lo que se ve sea lo que se imprime.
 */
import { DOCTOR } from '@/config/clinic';
import { ageFrom } from '@/lib/medical/obstetrics';
import { folio, formatDateFull } from '@/lib/medical/format';
import type { Prescription } from '@/lib/medical/types';
import { clinicDateOf, todayInClinic } from '@/lib/schedule';

export interface HojaReceta {
  /** "R-000023"; vacío en una hoja en blanco */
  folio: string;
  date: string;
  patient: string;
  cedula: string;
  age: string;
  diagnosis: string;
  /** Muestra el «Rp.» antes de los medicamentos */
  showRp: boolean;
  /** Una línea por renglón. "1. …" sale en negrita; las que empiezan con espacio, sangradas */
  body: string;
  instructions: string;
  nextVisit: string;
}

/** Medidas de la hoja (mm) y estilos (pt). La zona de texto queda dentro del marco del membrete. */
export const HOJA = {
  width: 210,
  height: 297,
  left: 24,
  right: 188,
  headerY: 80, // fecha y número de receta
  patientY: 88,
  diagnosisY: 95.5,
  ruleY: 99.5,
  rpY: 110,
  bodyY: 118, // primera línea de los medicamentos (sin «Rp.»: 108)
  bottom: 242, // última línea posible antes de la firma
  continueY: 84, // primera línea en una hoja de continuación
  signature: { x1: 128, x2: 182, y: 250 },
  size: { label: 7.5, header: 10, patient: 10.5, title: 11, line: 10.5, instructions: 10, rp: 20 },
  /** Alto de renglón (mm) a escala 1 */
  lineHeight: { title: 5.3, line: 4.9, instructions: 4.7 },
  gap: { title: 2.2, blank: 2.5, beforeInstructions: 3.5, afterLabel: 5, beforeNext: 3 },
  indent: 5,
  /** Si el texto no entra se achica hasta este factor; más allá sigue en otra hoja */
  scales: [1, 0.94, 0.88, 0.82, 0.76],
  color: {
    teal: [27, 156, 163] as [number, number, number],
    purple: [148, 111, 176] as [number, number, number],
    ink: [30, 41, 59] as [number, number, number],
    soft: [71, 85, 105] as [number, number, number],
    muted: [100, 116, 139] as [number, number, number],
    rule: [159, 214, 217] as [number, number, number],
  },
} as const;

export type BodyLineKind = 'title' | 'detail' | 'line' | 'blank';
export interface BodyLine {
  kind: BodyLineKind;
  text: string;
}

export function bodyLines(body: string): BodyLine[] {
  return body.split(/\r?\n/).map((raw) => {
    const text = raw.trim();
    if (!text) return { kind: 'blank', text: '' };
    if (/^\d+[.)]\s/.test(text)) return { kind: 'title', text };
    return { kind: /^[ \t]/.test(raw) ? 'detail' : 'line', text };
  });
}

export function hojaFromPrescription(rx: Prescription): HojaReceta {
  const issued = clinicDateOf(rx.issuedAt);
  const age = ageFrom(rx.patientBirthDate, issued);
  const body = rx.items
    .map((item, i) => {
      const title = `${i + 1}. ${item.medication}${item.quantity ? ` — Cant.: ${item.quantity}` : ''}`;
      const detail = [item.dose, item.frequency, item.duration ? `por ${item.duration}` : ''].filter(Boolean).join(' · ');
      return detail ? `${title}\n   ${detail}` : title;
    })
    .join('\n');
  return {
    folio: folio('R', rx.folio),
    date: `${DOCTOR.city}, ${formatDateFull(issued)}`,
    patient: rx.patientName,
    cedula: rx.patientCedula,
    age: age !== null ? `${age} años` : '',
    diagnosis: rx.diagnosis ?? '',
    showRp: true,
    body,
    instructions: rx.instructions ?? '',
    nextVisit: rx.nextVisit ? formatDateFull(rx.nextVisit) : '',
  };
}

export function blankHoja(): HojaReceta {
  return {
    folio: '',
    date: `${DOCTOR.city}, ${formatDateFull(todayInClinic())}`,
    patient: '',
    cedula: '',
    age: '',
    diagnosis: '',
    showRp: true,
    body: '',
    instructions: '',
    nextVisit: '',
  };
}

// ---------------------------------------------------------------------------
// Cambios guardados en este equipo (no modifican la receta registrada)
// ---------------------------------------------------------------------------

const KEY = 'gyneac-hoja:';
export const BLANK_KEY = 'blanca';

function isHoja(value: unknown): value is HojaReceta {
  if (!value || typeof value !== 'object') return false;
  const v = value as Record<string, unknown>;
  return ['folio', 'date', 'patient', 'cedula', 'age', 'diagnosis', 'body', 'instructions', 'nextVisit'].every((k) => typeof v[k] === 'string') && typeof v.showRp === 'boolean';
}

export function storedHoja(id: string): HojaReceta | null {
  try {
    const parsed = JSON.parse(localStorage.getItem(KEY + id) ?? 'null');
    return isHoja(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

export function saveHoja(id: string, hoja: HojaReceta) {
  try {
    localStorage.setItem(KEY + id, JSON.stringify(hoja));
  } catch {
    // almacenamiento lleno o bloqueado: los cambios valen solo mientras la página esté abierta
  }
}

export function forgetHoja(id: string) {
  try {
    localStorage.removeItem(KEY + id);
  } catch {
    // nada que borrar
  }
}

/** La hoja de una receta: con los cambios hechos en este equipo, si los hay. */
export function hojaOf(rx: Prescription): HojaReceta {
  return storedHoja(rx.id) ?? hojaFromPrescription(rx);
}
