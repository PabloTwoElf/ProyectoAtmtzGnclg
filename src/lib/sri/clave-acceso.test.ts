import { describe, expect, it } from 'vitest';
import { claveAcceso, isValidClaveAcceso, modulo11 } from './clave-acceso';

describe('clave de acceso SRI', () => {
  it('módulo 11 (ejemplo de la ficha técnica del SRI: 41261533 → 6)', () => {
    expect(modulo11('41261533')).toBe(6);
  });

  it('genera 49 dígitos con dígito verificador válido', () => {
    const clave = claveAcceso({
      fechaEmision: '2026-12-10',
      ruc: '1803456789001',
      ambiente: '1',
      establecimiento: '1',
      puntoEmision: '1',
      secuencial: 45,
      codigoNumerico: '12345678',
    });
    expect(clave).toHaveLength(49);
    expect(clave.slice(0, 8)).toBe('10122026');
    expect(clave.slice(8, 10)).toBe('01');
    expect(clave.slice(10, 23)).toBe('1803456789001');
    expect(clave.slice(24, 30)).toBe('001001');
    expect(clave.slice(30, 39)).toBe('000000045');
    expect(isValidClaveAcceso(clave)).toBe(true);
    const altered = clave.slice(0, 30) + (clave[30] === '9' ? '8' : '9') + clave.slice(31);
    expect(isValidClaveAcceso(altered)).toBe(false);
  });

  it('rechaza datos incompletos', () => {
    expect(() =>
      claveAcceso({ fechaEmision: '2026-12-10', ruc: '', ambiente: '1', establecimiento: '1', puntoEmision: '1', secuencial: 1, codigoNumerico: '1' })
    ).toThrow();
  });
});
