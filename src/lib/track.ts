/**
 * Analítica (Google Tag Manager y/o GA4), siempre detrás del consentimiento de cookies.
 *
 * - GTM: NEXT_PUBLIC_GTM_ID (por defecto el contenedor del consultorio). Vacío = sin GTM.
 * - GA4 directo: NEXT_PUBLIC_GA_ID (G-XXXXXXXXXX). Úsalo solo si GA4 NO está configurado
 *   dentro de GTM; si están los dos, las visitas se cuentan dos veces.
 */
declare global {
  interface Window {
    dataLayer?: unknown[];
    gtag?: (...args: unknown[]) => void;
  }
}

export const GTM_ID = process.env.NEXT_PUBLIC_GTM_ID ?? 'GTM-PJBP95BD';
export const GA_ID = process.env.NEXT_PUBLIC_GA_ID ?? '';
export const CONSENT_KEY = 'consent-analytics';
export const CONSENT_RESET_EVENT = 'consent-analytics-reset';

/** Lista cerrada: nunca enviar nombre, cédula, teléfono, motivo de consulta ni servicio (datos de salud). */
export const ANALYTICS_EVENTS = [
  'whatsapp_click',
  'call_click',
  'directions_click',
  'review_click',
  'social_click',
  'reserva_click',
  'reserva_enviada',
] as const;
export type AnalyticsEvent = (typeof ANALYTICS_EVENTS)[number];

export function isAnalyticsEvent(value: string): value is AnalyticsEvent {
  return (ANALYTICS_EVENTS as readonly string[]).includes(value);
}

export function hasAnalyticsConsent(): boolean {
  try {
    return window.localStorage.getItem(CONSENT_KEY) === 'granted';
  } catch {
    return false;
  }
}

export function track(name: AnalyticsEvent): void {
  if (typeof window === 'undefined' || !hasAnalyticsConsent()) return;
  window.dataLayer = window.dataLayer || [];
  window.dataLayer.push({ event: name });
  // link_url vacío para no enviar el texto prellenado de WhatsApp
  if (GA_ID) window.gtag?.('event', name, { link_url: '' });
}

/** Evento que corresponde a un clic en un enlace, o null. `data-ga` manda sobre la URL. */
export function eventForLink(link: HTMLAnchorElement): AnalyticsEvent | null {
  const explicit = link.dataset.ga;
  if (explicit && isAnalyticsEvent(explicit)) return explicit;

  const href = link.getAttribute('href') ?? '';
  if (href.startsWith('https://wa.me/') || href.startsWith('https://api.whatsapp.com/')) return 'whatsapp_click';
  if (href.startsWith('tel:')) return 'call_click';
  if (href.startsWith('https://www.google.com/maps') || href.startsWith('https://maps.google.com')) return 'directions_click';
  if (href === '/resena') return 'review_click';
  if (href === '/reservar' || href.startsWith('/reservar?')) return 'reserva_click';
  if (/^https:\/\/([a-z]+\.)?(instagram|facebook|tiktok|youtube)\.com\//.test(href)) return 'social_click';
  return null;
}
