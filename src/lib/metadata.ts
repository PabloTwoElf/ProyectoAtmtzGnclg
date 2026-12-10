import type { Metadata } from 'next';
import { SITE } from './site';

/**
 * Metadatos de todo el sitio. Cada página que quiera su propio canonical lo declara
 * (aquí no, para que /servicios o /reservar no apunten a la portada).
 */
export const siteMetadata: Metadata = {
  metadataBase: new URL(SITE.url),
  title: { default: SITE.title, template: `%s | ${SITE.name}, ginecólogo en Ambato` },
  description: SITE.description,
  keywords: [...SITE.keywords],
  openGraph: {
    type: 'website',
    locale: 'es_EC',
    siteName: SITE.name,
    title: SITE.title,
    description: SITE.description,
    images: [{ url: '/og.jpg', width: 1200, height: 630, alt: 'Dr. Álex Criollo, ginecólogo y obstetra en Ambato' }],
  },
  twitter: { card: 'summary_large_image' },
  ...(process.env.NEXT_PUBLIC_GSC_TOKEN
    ? { verification: { google: process.env.NEXT_PUBLIC_GSC_TOKEN } }
    : {}),
};
