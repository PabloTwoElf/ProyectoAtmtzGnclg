import type { Metadata } from 'next';
import Script from 'next/script';
import { Inter, Fraunces } from 'next/font/google';
import './globals.css';
import { LINKS, HOSPITAL, OFFICE_HOURS } from '../constants/links';

// Contenedor de Google Tag Manager (las etiquetas se gestionan desde tagmanager.google.com)
const GTM_ID = 'GTM-PJBP95BD';

const inter = Inter({ subsets: ['latin'], variable: '--font-body' });
const fraunces = Fraunces({
  subsets: ['latin'],
  variable: '--font-display',
  weight: ['500', '600', '700'],
  style: ['normal', 'italic'],
});

export const metadata: Metadata = {
  title: 'Dr. Álex Criollo | Ginecólogo en Ambato — Hospital Santa Inés',
  description:
    'Consulta ginecológica y obstétrica con el Dr. Álex Criollo en Ambato, Hospital Santa Inés, consultorio 205. Control prenatal, ecografías, Papanicolaou y atención integral para la salud de la mujer.',
  keywords: [
    'ginecólogo Ambato',
    'ginecología y obstetricia Ambato',
    'Hospital Santa Inés',
    'consultorio 205 Hospital Santa Inés',
    'control prenatal Ambato',
    'ecografía ginecológica Ambato',
    'Papanicolaou Ambato',
    'Dr. Álex Criollo',
  ],
  openGraph: {
    title: 'Dr. Álex Criollo | Ginecólogo en Ambato — Hospital Santa Inés',
    description:
      'Atención ginecológica y obstétrica en el Hospital Santa Inés, consultorio 205, Ambato.',
    locale: 'es_EC',
    type: 'website',
  },
};

// Días de la semana en formato schema.org, derivados de OFFICE_HOURS
const DAY_NAME_TO_SCHEMA: Record<string, string> = {
  Lunes: 'Monday',
  Martes: 'Tuesday',
  Miércoles: 'Wednesday',
  Jueves: 'Thursday',
  Viernes: 'Friday',
  Sábado: 'Saturday',
  Domingo: 'Sunday',
};

const openingHoursSpecification = OFFICE_HOURS.map((slot) => {
  const dayOfWeek = slot.days
    .split(/,| y /)
    .map((d) => d.trim())
    .filter(Boolean)
    .map((d) => DAY_NAME_TO_SCHEMA[d])
    .filter(Boolean);

  const [opens, closes] = slot.time
    .split('-')
    .map((t) => t.trim().replace('h', ':').replace(/:$/, ':00'));

  return {
    '@type': 'OpeningHoursSpecification',
    dayOfWeek,
    opens,
    closes,
  };
});

const jsonLd = {
  '@context': 'https://schema.org',
  '@type': 'Physician',
  name: 'Dr. Álex Criollo',
  medicalSpecialty: 'Gynecologic',
  telephone: '+593992696599',
  address: {
    '@type': 'PostalAddress',
    streetAddress: `${HOSPITAL.name}, ${HOSPITAL.office}, ${HOSPITAL.street}`,
    addressLocality: HOSPITAL.city,
    addressCountry: 'EC',
  },
  openingHoursSpecification,
  sameAs: [LINKS.social.facebook, LINKS.social.instagram],
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="es" suppressHydrationWarning>
      <body className={`${inter.variable} ${fraunces.variable} ${inter.className}`} suppressHydrationWarning>
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
        />
        <Script id="gtm-init" strategy="afterInteractive">
          {`window.dataLayer = window.dataLayer || [];
function gtag(){dataLayer.push(arguments);}
gtag('js', new Date());`}
        </Script>
        <Script
          id="gtm"
          strategy="afterInteractive"
          src={`https://www.googletagmanager.com/gtm.js?id=${GTM_ID}`}
        />
        {children}
      </body>
    </html>
  );
}
