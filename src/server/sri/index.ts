/**
 * Facturación electrónica del SRI (Ecuador) — servicio separado, listo para conectar.
 *
 * Hoy el sistema genera la PRE-FACTURA en PDF (en el navegador) y deja todo preparado para emitir
 * la factura electrónica real. Para conectarla hay dos caminos; ambos solo implementan `SriProvider`:
 *
 *  1. Un proveedor de facturación electrónica con API (lo más simple): recibe `FacturaInput`,
 *     firma, envía al SRI y devuelve la autorización.
 *  2. Directo al SRI: generar el XML de la factura (versión 1.1.0), firmarlo XAdES-BES con el
 *     certificado .p12 del doctor, enviarlo al web service de Recepción y consultar Autorización
 *     (ambiente de pruebas: celcer.sri.gob.ec · producción: cel.sri.gob.ec).
 *
 * Variables: SRI_PROVIDER, SRI_RUC, SRI_RAZON_SOCIAL, SRI_ESTABLECIMIENTO, SRI_PUNTO_EMISION, SRI_AMBIENTE.
 * IMPORTANTE: confirma con tu contador la tarifa de IVA de cada servicio (los servicios de salud
 * suelen ser tarifa 0 %) y si eres o no obligado a llevar contabilidad.
 */
import { EMISOR } from '@/config/clinic';
import { claveAcceso } from '@/lib/sri/clave-acceso';
import type { BillingData, BuyerIdType, Charge, PaymentMethod } from '@/lib/medical/types';

/** Tabla 6 del SRI: tipo de identificación del comprador */
const TIPO_IDENTIFICACION: Record<BuyerIdType, string> = {
  RUC: '04',
  CEDULA: '05',
  PASAPORTE: '06',
  CONSUMIDOR_FINAL: '07',
};

/** Tabla 24 del SRI: formas de pago */
const FORMA_PAGO: Record<PaymentMethod, { codigo: string; nombre: string }> = {
  EFECTIVO: { codigo: '01', nombre: 'Sin utilización del sistema financiero' },
  TRANSFERENCIA: { codigo: '20', nombre: 'Otros con utilización del sistema financiero' },
  TARJETA: { codigo: '19', nombre: 'Tarjeta de crédito' },
};

export interface FacturaInput {
  emisor: typeof EMISOR;
  fechaEmision: string;
  secuencial: number;
  comprador: BillingData & { tipoIdentificacionSri: string };
  items: Array<{
    codigo: string;
    descripcion: string;
    cantidad: number;
    precioUnitario: number;
    descuento: number;
    /** Porcentaje de IVA (0 para servicios de salud, confirmar con el contador) */
    iva: number;
  }>;
  formaPago: { codigo: string; nombre: string; total: number };
  total: number;
  referenciaInterna: string;
}

export interface SriResult {
  estado: 'AUTORIZADA' | 'DEVUELTA' | 'NO_AUTORIZADA' | 'NO_CONFIGURADO';
  claveAcceso?: string;
  numeroAutorizacion?: string;
  mensajes: string[];
}

export interface SriProvider {
  readonly nombre: string;
  configurado(): boolean;
  emitirFactura(input: FacturaInput): Promise<SriResult>;
}

/** Proveedor por defecto: no emite nada y explica qué falta. */
class SinProveedor implements SriProvider {
  readonly nombre = 'ninguno';
  configurado() {
    return false;
  }
  async emitirFactura(input: FacturaInput): Promise<SriResult> {
    return {
      estado: 'NO_CONFIGURADO',
      mensajes: [
        'La facturación electrónica todavía no está conectada.',
        EMISOR.ruc ? `Emisor: RUC ${EMISOR.ruc}.` : 'Falta configurar el RUC del emisor (SRI_RUC).',
        `Pre-factura lista: ${input.items.length} ítem(s) por $${input.total.toFixed(2)}.`,
      ],
    };
  }
}

export function getSriProvider(): SriProvider {
  switch (process.env.SRI_PROVIDER) {
    // case 'mi-proveedor': return new MiProveedor();
    default:
      return new SinProveedor();
  }
}

/** Arma los datos de la factura a partir de un cobro con datos de facturación. */
export function facturaFromCharge(charge: Charge, billing: BillingData): FacturaInput {
  return {
    emisor: EMISOR,
    fechaEmision: charge.chargedOn,
    secuencial: charge.folio,
    comprador: { ...billing, tipoIdentificacionSri: TIPO_IDENTIFICACION[billing.idType] },
    items: [
      {
        codigo: 'SERV-001',
        descripcion: charge.concept,
        cantidad: 1,
        precioUnitario: charge.amount,
        descuento: 0,
        iva: 0,
      },
    ],
    formaPago: { ...FORMA_PAGO[charge.method], total: charge.amount },
    total: charge.amount,
    referenciaInterna: `C-${String(charge.folio).padStart(6, '0')}`,
  };
}

/** Clave de acceso de muestra (solo si hay RUC configurado), para revisar el formato. */
export function claveAccesoPreview(input: FacturaInput): string | null {
  if (!/^\d{13}$/.test(input.emisor.ruc)) return null;
  return claveAcceso({
    fechaEmision: input.fechaEmision,
    ruc: input.emisor.ruc,
    ambiente: input.emisor.ambiente,
    establecimiento: input.emisor.establecimiento,
    puntoEmision: input.emisor.puntoEmision,
    secuencial: input.secuencial,
    codigoNumerico: String(input.secuencial).padStart(8, '0').slice(-8),
  });
}
