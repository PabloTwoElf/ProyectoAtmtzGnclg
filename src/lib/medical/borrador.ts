/**
 * Ficha nueva a partir de lo que se buscó en el buscador de pacientes (recetas, cobros, agenda):
 * una cédula, un pasaporte o los nombres y apellidos.
 */
import type { PatientInput } from './types';

export type PatientDraft = Partial<Pick<PatientInput, 'idType' | 'cedula' | 'firstName' | 'lastName' | 'phone'>>;

export function draftFromQuery(query: string): PatientDraft {
  const text = query.trim().replace(/\s+/g, ' ');
  if (!text) return {};
  const compact = text.replace(/[\s-]/g, '');
  if (/^\d+$/.test(compact)) return { idType: 'CEDULA', cedula: compact };
  if (/^[A-Za-z0-9]{5,20}$/.test(compact) && /\d/.test(compact)) return { idType: 'PASAPORTE', cedula: compact.toUpperCase() };
  // Nombres: "Ana Pérez" · "Ana Pérez López" · "María José Pérez López"
  const words = text.split(' ');
  const split = words.length >= 4 ? 2 : 1;
  return { firstName: words.slice(0, split).join(' '), lastName: words.slice(split).join(' ') };
}
