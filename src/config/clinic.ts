/**
 * Datos del doctor y del consultorio que salen impresos en recetas y comprobantes.
 * Cambia aquí el registro profesional y el RUC cuando los tengas a mano.
 */
import { HOSPITAL, LINKS } from '../constants/links';

export const DOCTOR = {
  name: 'Dr. Álex Criollo Rodríguez',
  shortName: 'Dr. Álex Criollo',
  specialty: 'Ginecología y Obstetricia',
  brand: 'GYNE-AC',
  /** Registro profesional (MSP / SENESCYT). Déjalo vacío si no quieres imprimirlo. */
  registration: process.env.NEXT_PUBLIC_DOCTOR_REGISTRO || '',
  phone: '099 269 6599',
  email: LINKS.email,
  address: `${HOSPITAL.name}, ${HOSPITAL.office} · ${HOSPITAL.street}, ${HOSPITAL.city}`,
  city: HOSPITAL.city,
};

/**
 * Emisor para la facturación electrónica del SRI.
 * Se completa con variables de entorno cuando se conecte el proveedor (ver src/server/sri).
 */
export const EMISOR = {
  ruc: process.env.SRI_RUC || '',
  razonSocial: process.env.SRI_RAZON_SOCIAL || 'CRIOLLO RODRIGUEZ ALEX',
  nombreComercial: 'GYNE-AC Ginecología y Obstetricia',
  direccionMatriz: `${HOSPITAL.street}, ${HOSPITAL.city}`,
  establecimiento: process.env.SRI_ESTABLECIMIENTO || '001',
  puntoEmision: process.env.SRI_PUNTO_EMISION || '001',
  /** 1 = pruebas, 2 = producción */
  ambiente: (process.env.SRI_AMBIENTE === '2' ? '2' : '1') as '1' | '2',
  obligadoContabilidad: 'NO' as 'SI' | 'NO',
};
