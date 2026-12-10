/**
 * Datos del consultorio para SEO (metadatos, JSON-LD, sitemap).
 * Nombre, dirección y teléfono deben coincidir EXACTO con el perfil de Google Business.
 * Dirección, horario y redes salen de src/constants/links.js para no repetirlos.
 */
import { HOSPITAL, LINKS } from '../constants/links';
import { OFFICE_BLOCKS, SCHEMA_DAYS } from './schedule';

export const SITE = {
  url: (process.env.NEXT_PUBLIC_SITE_URL || 'https://ginecac.vercel.app').replace(/\/+$/, ''),
  name: 'Dr. Álex Criollo',
  title: 'Ginecólogo en Ambato | Partos y Control Prenatal — Dr. Álex Criollo',
  description:
    'Ginecólogo y obstetra en Ambato. Parto y cesárea humanizada, control prenatal, ecografías, Papanicolaou, colposcopía y menopausia. Hospital Santa Inés, consultorio 205. Reserva tu cita en línea.',
  keywords: [
    'ginecólogo Ambato',
    'ginecólogo obstetra Ambato',
    'partos Ambato',
    'cesárea humanizada Ambato',
    'control prenatal Ambato',
    'ecografía obstétrica Ambato',
    'Papanicolaou Ambato',
    'Hospital Santa Inés Ambato',
    'Dr. Álex Criollo',
  ],
  phone: '+593992696599',
  email: 'info@dralexcriollo.com',
  address: {
    street: `${HOSPITAL.name}, ${HOSPITAL.office}, ${HOSPITAL.street}`,
    city: HOSPITAL.city,
    region: 'Tungurahua',
    country: 'EC',
  },
  hours: OFFICE_BLOCKS.map((block) => ({
    days: block.weekdays.map((day) => SCHEMA_DAYS[day]),
    opens: block.start,
    closes: block.end,
  })),
  services: [
    'Parto normal',
    'Cesárea humanizada',
    'Control prenatal',
    'Ecografía obstétrica y ginecológica',
    'Prevención de cáncer de cuello uterino (Papanicolaou y colposcopía)',
    'Control preventivo de mama',
    'Menopausia',
    'Planificación familiar',
    'Miomatosis uterina',
  ],
  /** Agregar aquí la ficha de Google Maps cuando exista. */
  sameAs: [LINKS.social.facebook, LINKS.social.instagram] as readonly string[],
} as const;
