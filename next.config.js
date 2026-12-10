/** @type {import('next').NextConfig} */

// La reserva en línea se activa sola si el build tiene las claves de Supabase,
// y también en tu PC (modo local con datos de prueba, ver src/lib/data-mode.ts).
// Para apagarla a mano: RESERVAS_ONLINE=0 en Vercel y volver a desplegar.
const supabaseReady = Boolean(
  (process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL) &&
    process.env.SUPABASE_SERVICE_ROLE_KEY
);
const localMode = !process.env.VERCEL;
const reservasOnline = (supabaseReady || localMode) && process.env.RESERVAS_ONLINE !== '0';

const nextConfig = {
  reactStrictMode: true,
  swcMinify: true,
  env: {
    NEXT_PUBLIC_APP_URL: process.env.NEXT_PUBLIC_APP_URL,
    NEXT_PUBLIC_RESERVAS_ONLINE: reservasOnline ? '1' : '',
  },
  output: 'standalone',
  experimental: {
    // La hoja membretada se lee del disco en esta ruta: hay que incluirla en el despliegue
    outputFileTracingIncludes: {
      '/api/admin/membrete': ['./src/assets/membrete/**'],
    },
  },
}

module.exports = nextConfig
