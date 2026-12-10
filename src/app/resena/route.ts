import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

/**
 * Destino fijo para el QR o chip NFC de "Déjanos tu reseña".
 * El enlace sale de Google Business > "Pedir reseñas" y va en GOOGLE_REVIEW_URL.
 */
export function GET(request: Request): NextResponse {
  const target = process.env.GOOGLE_REVIEW_URL;
  return NextResponse.redirect(target ? new URL(target) : new URL('/', request.url), 307);
}
