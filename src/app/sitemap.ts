import type { MetadataRoute } from 'next';
import { SITE } from '../lib/site';

export default function sitemap(): MetadataRoute.Sitemap {
  // Agregar aquí cada página pública nueva.
  const pages: { path: string; priority: number; changeFrequency: 'weekly' | 'monthly' | 'yearly' }[] = [
    { path: '/', priority: 1, changeFrequency: 'weekly' },
    { path: '/reservar', priority: 0.9, changeFrequency: 'monthly' },
    { path: '/servicios', priority: 0.8, changeFrequency: 'monthly' },
    { path: '/preguntas-frecuentes', priority: 0.6, changeFrequency: 'monthly' },
    { path: '/contacto', priority: 0.6, changeFrequency: 'yearly' },
    { path: '/privacidad', priority: 0.2, changeFrequency: 'yearly' },
  ];
  return pages.map((page) => ({
    url: `${SITE.url}${page.path === '/' ? '/' : page.path}`,
    changeFrequency: page.changeFrequency,
    priority: page.priority,
  }));
}
