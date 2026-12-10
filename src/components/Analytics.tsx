'use client';

import Script from 'next/script';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { CONSENT_KEY, CONSENT_RESET_EVENT, GA_ID, GTM_ID, eventForLink, track } from '../lib/track';

type Consent = 'unknown' | 'granted' | 'denied';

function readConsent(): Consent {
  try {
    const saved = window.localStorage.getItem(CONSENT_KEY);
    return saved === 'granted' || saved === 'denied' ? saved : 'unknown';
  } catch {
    return 'unknown';
  }
}

/**
 * Aviso de cookies + carga de Google Tag Manager / GA4 solo con consentimiento.
 * Mide clics en WhatsApp, llamadas, mapa, reseñas, redes y reservas (sin datos personales).
 */
export function Analytics() {
  const [consent, setConsent] = useState<Consent | null>(null);

  useEffect(() => {
    setConsent(readConsent());
    const onReset = () => setConsent('unknown');
    window.addEventListener(CONSENT_RESET_EVENT, onReset);
    return () => window.removeEventListener(CONSENT_RESET_EVENT, onReset);
  }, []);

  useEffect(() => {
    if (consent !== 'granted') return;
    const onClick = (e: MouseEvent) => {
      const link = e.target instanceof Element ? e.target.closest('a') : null;
      const name = link ? eventForLink(link) : null;
      if (name) track(name);
    };
    document.addEventListener('click', onClick);
    return () => document.removeEventListener('click', onClick);
  }, [consent]);

  const decide = (value: 'granted' | 'denied') => {
    try {
      window.localStorage.setItem(CONSENT_KEY, value);
    } catch {
      // Sin almacenamiento: la decisión dura solo esta visita.
    }
    setConsent(value);
  };

  if ((!GA_ID && !GTM_ID) || consent === null || consent === 'denied') return null;

  if (consent === 'granted') {
    return (
      <>
        {GTM_ID && (
          <Script id="gtm" strategy="afterInteractive">
            {`(function(w,d,s,l,i){w[l]=w[l]||[];w[l].push({'gtm.start':new Date().getTime(),event:'gtm.js'});var f=d.getElementsByTagName(s)[0],j=d.createElement(s),dl=l!='dataLayer'?'&l='+l:'';j.async=true;j.src='https://www.googletagmanager.com/gtm.js?id='+i+dl;f.parentNode.insertBefore(j,f);})(window,document,'script','dataLayer',${JSON.stringify(GTM_ID)});`}
          </Script>
        )}
        {GA_ID && (
          <>
            <Script
              src={`https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(GA_ID)}`}
              strategy="afterInteractive"
            />
            <Script id="ga4-init" strategy="afterInteractive">
              {`window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments);}window.gtag=gtag;
gtag('js',new Date());gtag('config',${JSON.stringify(GA_ID)},{allow_google_signals:false,allow_ad_personalization_signals:false});`}
            </Script>
          </>
        )}
      </>
    );
  }

  return (
    <div
      role="dialog"
      aria-label="Aviso de cookies"
      className="fixed inset-x-4 bottom-4 z-[100] mx-auto max-w-xl rounded-3xl border border-white bg-white/90 p-5 text-[--text] shadow-[0_20px_50px_-20px_rgba(43,29,54,.4)] backdrop-blur-xl"
    >
      <p className="mb-4 text-sm leading-relaxed text-gray-700">
        Usamos cookies de analítica para saber cuántas personas visitan la página y qué botones usan. No
        recogemos tu nombre ni datos médicos.{' '}
        <Link href="/privacidad" className="font-semibold text-[#6A4C93] underline underline-offset-2">
          Más información
        </Link>
      </p>
      <div className="flex gap-3">
        <button
          type="button"
          onClick={() => decide('granted')}
          className="min-h-[44px] flex-1 rounded-full bg-[#6A4C93] px-5 text-sm font-semibold text-white transition hover:bg-[#583C7E]"
        >
          Aceptar
        </button>
        <button
          type="button"
          onClick={() => decide('denied')}
          className="min-h-[44px] flex-1 rounded-full border border-gray-300 px-5 text-sm font-semibold text-gray-700 transition hover:bg-gray-50"
        >
          Rechazar
        </button>
      </div>
    </div>
  );
}

/** Botón para volver a mostrar el aviso de cookies (pie de página). */
export function CookieSettingsButton({ className }: { className?: string }) {
  return (
    <button
      type="button"
      className={className}
      onClick={() => {
        try {
          window.localStorage.removeItem(CONSENT_KEY);
        } catch {
          // nada que borrar
        }
        window.dispatchEvent(new Event(CONSENT_RESET_EVENT));
      }}
    >
      Preferencias de cookies
    </button>
  );
}
