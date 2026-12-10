import { SITE } from '../lib/site';
import { LINKS } from '../constants/links';

/** Ficha de médico para Google. Sin aggregateRating a propósito: Google no muestra estrellas de reseñas propias. */
export function JsonLd() {
  const data = {
    '@context': 'https://schema.org',
    '@type': 'Physician',
    '@id': `${SITE.url}/#consultorio`,
    name: SITE.name,
    url: SITE.url,
    image: `${SITE.url}/og.jpg`,
    description: SITE.description,
    telephone: SITE.phone,
    email: SITE.email,
    medicalSpecialty: ['https://schema.org/Gynecologic', 'https://schema.org/Obstetric'],
    address: {
      '@type': 'PostalAddress',
      streetAddress: SITE.address.street,
      addressLocality: SITE.address.city,
      addressRegion: SITE.address.region,
      addressCountry: SITE.address.country,
    },
    hasMap: LINKS.maps,
    areaServed: { '@type': 'City', name: SITE.address.city },
    openingHoursSpecification: SITE.hours.map((h) => ({
      '@type': 'OpeningHoursSpecification',
      dayOfWeek: h.days,
      opens: h.opens,
      closes: h.closes,
    })),
    availableService: SITE.services.map((name) => ({ '@type': 'MedicalProcedure', name })),
    ...(SITE.sameAs.length > 0 ? { sameAs: SITE.sameAs } : {}),
  };

  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: JSON.stringify(data).replace(/</g, '\\u003c') }}
    />
  );
}
