import { describe, expect, it } from 'vitest';
import { aprender, buscar, completar, dosisDe, sugerencias, tieneDato, tramoActual, tramos } from './autocompletar';
import { draftFromQuery } from './borrador';
import { cedulaDudosa, documentProblem, patientInputSchema } from './schemas';

const textos = (lista: Array<{ texto: string }>) => lista.map((s) => s.texto);

describe('autocompletar', () => {
  it('separa un texto en tramos', () => {
    expect(tramos('Sí presenta: hipertensión arterial, diabetes;\nasma')).toEqual(['Sí presenta', 'hipertensión arterial', 'diabetes', 'asma']);
  });

  it('aprende lo más usado y lo pone primero', () => {
    const aprendido = aprender({
      patients: [
        { personalHistory: 'Sí presenta: hipotiroidismo' },
        { personalHistory: 'Sí presenta: hipotiroidismo, migraña' },
        { personalHistory: 'Niega' },
        { personalHistory: 'Hipotiroidismo en tratamiento con levotiroxina' },
      ],
      evolutions: [],
      prescriptions: [],
    });
    const lista = sugerencias('personalHistory', aprendido);
    // "hipotiroidismo" aparece 2 veces como tramo: se suma a la frase de partida y sale primero
    expect(buscar(lista, 'hipo')[0]).toEqual({ texto: 'Hipotiroidismo', veces: 2 });
    expect(textos(buscar(lista, 'hipo'))).toContain('Hipotiroidismo en tratamiento con levotiroxina');
    // "Sí presenta" aprendido se une a la frase de partida y conserva los dos puntos
    expect(lista.find((s) => s.texto === 'Sí presenta:')?.veces).toBe(2);
  });

  it('completa "nin" con Ninguno y "si" con Sí presenta, sin importar tildes', () => {
    const lista = sugerencias('surgicalHistory', null);
    expect(textos(buscar(lista, 'nin'))[0]).toBe('Ninguno');
    expect(textos(buscar(lista, 'si pre'))[0]).toBe('Sí presenta:');
    expect(textos(buscar(lista, 'cesar'))[0]).toBe('Cesárea');
  });

  it('no sugiere lo que ya está escrito completo', () => {
    expect(textos(buscar(sugerencias('contraception', null), 'ninguno'))).not.toContain('Ninguno');
  });

  it('completa solo el tramo que se está escribiendo', () => {
    const texto = 'Sí presenta: hipertensión arterial, diab';
    expect(tramoActual(texto, texto.length).consulta).toBe('diab');
    expect(completar(texto, texto.length, 'Diabetes mellitus tipo 2')).toEqual({
      texto: 'Sí presenta: hipertensión arterial, Diabetes mellitus tipo 2',
      cursor: 'Sí presenta: hipertensión arterial, Diabetes mellitus tipo 2'.length,
    });
    // "Sí presenta:" deja el espacio listo para el antecedente
    expect(completar('si', 2, 'Sí presenta:').texto).toBe('Sí presenta: ');
    expect(completar('Sí presenta: ', 13, 'Cesárea').texto).toBe('Sí presenta: Cesárea');
  });

  it('aprende la dosis habitual de cada medicamento', () => {
    const fluconazol = { medication: 'Fluconazol 150 mg cápsulas', quantity: '1 (uno)', dose: '1 cápsula', frequency: 'una sola vez', duration: 'dosis única' };
    const aprendido = aprender({
      patients: [],
      evolutions: [],
      prescriptions: [
        { items: [fluconazol], instructions: 'Abstinencia sexual durante el tratamiento' },
        { items: [{ ...fluconazol, quantity: '2 (dos)', frequency: 'cada 72 horas', duration: '2 dosis' }] },
        { items: [fluconazol] },
      ],
    });
    expect(dosisDe('fluconazol 150 MG capsulas', aprendido)).toEqual({ quantity: '1 (uno)', dose: '1 cápsula', frequency: 'una sola vez', duration: 'dosis única' });
    expect(dosisDe('Paracetamol 500 mg tabletas', aprendido)).toBeNull();
    expect(aprendido.campos.instructions?.[0]).toEqual(['Abstinencia sexual durante el tratamiento', 1]);
  });

  it('"Niega" o "Ninguna" no cuentan como alergia', () => {
    for (const texto of ['Niega', 'ninguna', 'No refiere', 'Ninguna conocida', 'Niega alergias', '', null]) expect(tieneDato(texto)).toBe(false);
    for (const texto of ['Penicilina', 'Sí presenta: AINES']) expect(tieneDato(texto)).toBe(true);
  });
});

describe('cédula al registrar', () => {
  const base = { firstName: 'Ana', lastName: 'Pérez', phone: '0991234567' };

  it('deja guardar una cédula de 10 dígitos aunque el dígito verificador no cuadre (solo avisa)', () => {
    expect(cedulaDudosa('CEDULA', '1804567893')).toBe(true);
    expect(cedulaDudosa('CEDULA', '1710034065')).toBe(false);
    expect(patientInputSchema.safeParse({ ...base, idType: 'CEDULA', cedula: '1804567893' }).success).toBe(true);
  });

  it('pide 10 dígitos', () => {
    expect(documentProblem('CEDULA', '18045678')).toMatch(/10 dígitos/);
    expect(patientInputSchema.safeParse({ ...base, idType: 'CEDULA', cedula: '18045678' }).success).toBe(false);
  });

  it('convierte lo buscado en el borrador de la ficha nueva', () => {
    expect(draftFromQuery('1710034065')).toEqual({ idType: 'CEDULA', cedula: '1710034065' });
    expect(draftFromQuery('AB123456')).toEqual({ idType: 'PASAPORTE', cedula: 'AB123456' });
    expect(draftFromQuery('Ana Pérez López')).toEqual({ firstName: 'Ana', lastName: 'Pérez López' });
    expect(draftFromQuery('María José Pérez López')).toEqual({ firstName: 'María José', lastName: 'Pérez López' });
  });
});
