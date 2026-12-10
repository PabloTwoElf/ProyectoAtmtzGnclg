/**
 * Clave de acceso de comprobantes electrónicos del SRI (49 dígitos).
 *
 * fecha(ddmmaaaa) + tipo(2) + RUC(13) + ambiente(1) + serie(6) + secuencial(9) + código numérico(8) + tipo emisión(1) + dígito verificador(1)
 */

/** Dígito verificador módulo 11 (pesos 2..7 de derecha a izquierda). 11 → 0, 10 → 1. */
export function modulo11(digits: string): number {
  if (!/^\d+$/.test(digits)) throw new Error('Solo dígitos');
  let factor = 2;
  let sum = 0;
  for (let i = digits.length - 1; i >= 0; i--) {
    sum += Number(digits[i]) * factor;
    factor = factor === 7 ? 2 : factor + 1;
  }
  const result = 11 - (sum % 11);
  return result === 11 ? 0 : result === 10 ? 1 : result;
}

export interface ClaveAccesoInput {
  /** YYYY-MM-DD */
  fechaEmision: string;
  /** 01 = factura */
  tipoComprobante?: string;
  ruc: string;
  /** 1 = pruebas, 2 = producción */
  ambiente: '1' | '2';
  establecimiento: string;
  puntoEmision: string;
  secuencial: number;
  /** 8 dígitos definidos por el emisor */
  codigoNumerico: string;
  /** 1 = emisión normal */
  tipoEmision?: string;
}

export function claveAcceso(input: ClaveAccesoInput): string {
  const [year, month, day] = input.fechaEmision.split('-');
  const parts = [
    `${day}${month}${year}`,
    input.tipoComprobante ?? '01',
    input.ruc,
    input.ambiente,
    input.establecimiento.padStart(3, '0'),
    input.puntoEmision.padStart(3, '0'),
    String(input.secuencial).padStart(9, '0'),
    input.codigoNumerico.padStart(8, '0'),
    input.tipoEmision ?? '1',
  ];
  const base = parts.join('');
  if (!/^\d{48}$/.test(base)) throw new Error('Datos incompletos para la clave de acceso (revisa RUC y serie)');
  return base + modulo11(base);
}

export function isValidClaveAcceso(clave: string): boolean {
  return /^\d{49}$/.test(clave) && modulo11(clave.slice(0, 48)) === Number(clave[48]);
}
