import { describe, expect, it } from 'vitest';
import type { Prescription } from '@/lib/medical/types';
import { bodyLines, hojaFromPrescription } from './receta-hoja';

const rx: Prescription = {
  id: 'rx-1',
  folio: 23,
  issuedAt: '2026-12-11T02:30:00Z', // 10 de diciembre, 21:30 en Ambato
  patientId: 'p-1',
  evolutionId: null,
  patientName: 'Andrea Sofía Pruebas Ramírez',
  patientCedula: '0502678907',
  patientBirthDate: '1994-03-15',
  patientPhone: '0987654321',
  diagnosis: 'Z34.8 Supervisión de otros embarazos normales',
  items: [
    { medication: 'Ácido fólico 1 mg tabletas', quantity: '30 (treinta)', dose: '1 tableta', frequency: 'Cada día', duration: '30 días' },
    { medication: 'Paracetamol 500 mg tabletas', quantity: '', dose: '', frequency: '', duration: '' },
  ],
  instructions: 'Signos de alarma: sangrado.',
  nextVisit: '2027-01-07',
  createdAt: '2026-12-11T02:30:00Z',
};

describe('hoja membretada', () => {
  it('arma la hoja desde la receta con fecha y edad de Ambato', () => {
    const hoja = hojaFromPrescription(rx);
    expect(hoja.folio).toBe('R-000023');
    expect(hoja.date).toBe('Ambato, 10 de diciembre de 2026');
    expect(hoja.age).toBe('32 años');
    expect(hoja.nextVisit).toBe('7 de enero de 2027');
    expect(hoja.body).toBe(
      '1. Ácido fólico 1 mg tabletas — Cant.: 30 (treinta)\n   1 tableta · Cada día · por 30 días\n2. Paracetamol 500 mg tabletas'
    );
  });

  it('distingue medicamentos, indicaciones sangradas y renglones vacíos', () => {
    expect(bodyLines('1. Uno\n   cada 8 h\n\nTexto libre\n2) Dos').map((l) => l.kind)).toEqual(['title', 'detail', 'blank', 'line', 'title']);
  });
});
