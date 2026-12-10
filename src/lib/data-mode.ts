/**
 * ¿Dónde se guardan los datos? Solo lee variables de entorno: sirve también en el middleware.
 *
 * - supabase: hay URL y service role key → base de datos real (producción).
 * - local:    sin Supabase y fuera de Vercel (tu PC) → datos de prueba en la carpeta .data/
 * - off:      sin Supabase en Vercel → panel y reserva en línea apagados (la web sigue con WhatsApp).
 */
export type DataMode = 'supabase' | 'local' | 'off';

export function supabaseConfigured(): boolean {
  return Boolean(
    (process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL) && process.env.SUPABASE_SERVICE_ROLE_KEY
  );
}

export function dataMode(): DataMode {
  // DATA_MODE=local fuerza los datos de prueba en tu PC aunque haya claves de Supabase (npm run demo)
  if (process.env.DATA_MODE === 'local' && !process.env.VERCEL) return 'local';
  if (supabaseConfigured()) return 'supabase';
  if (!process.env.VERCEL) return 'local';
  return 'off';
}

/** Solo para el modo local: nunca sirve en producción. */
const LOCAL_DEV_SECRET = 'gyneac-modo-local-solo-para-pruebas-en-tu-pc-0001';

/**
 * Clave con la que se firman las sesiones del panel.
 * En producción es obligatoria (AUTH_SECRET, mínimo 32 caracteres): sin ella nadie puede entrar.
 */
export function authSecret(): string | null {
  const secret = process.env.AUTH_SECRET;
  if (secret && secret.length >= 32) return secret;
  if (dataMode() === 'local') return LOCAL_DEV_SECRET;
  return null;
}
