# Dr. Álex Criollo — Ginecólogo en Ambato

Landing + reserva de citas en línea + panel del doctor. Next.js 14 (App Router), Tailwind, Supabase, Vercel.

- Web: https://ginecac.vercel.app (proyecto `ginecac` en Vercel, se despliega con cada push a `main`)
- Reservar: `/reservar` · Panel del doctor: `/admin`

## Puesta en marcha (una sola vez)

```bash
npm run configurar
```

Pide la URL y la clave *service_role* de Supabase y la contraseña del panel. Copia `supabase/schema.sql` al
portapapeles y abre el editor SQL de Supabase para pegarlo. Después guarda las variables en Vercel, vuelve a desplegar
producción y comprueba que la reserva responda. `npm run configurar -- --prueba` muestra lo que haría sin cambiar nada.

Mientras Supabase no esté configurado en Vercel, los botones "Reservar cita" siguen yendo a WhatsApp
(se cambian solos a `/reservar` en el siguiente despliegue con las claves; ver `next.config.js`).

### Variables de entorno (Vercel)

| Variable | Para qué |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | URL del proyecto de Supabase |
| `SUPABASE_SERVICE_ROLE_KEY` | Clave de servidor de Supabase (nunca en el navegador) |
| `ADMIN_API_KEY` | Contraseña del panel `/admin` |
| `NEXT_PUBLIC_SITE_URL` | Dominio público (canonical, sitemap, JSON-LD). Por defecto `https://ginecac.vercel.app` |
| `NEXT_PUBLIC_GTM_ID` | Contenedor de Google Tag Manager. Por defecto `GTM-PJBP95BD`; vacío lo apaga |
| `NEXT_PUBLIC_GA_ID` | GA4 directo (`G-…`). Solo si GA4 **no** está dentro de GTM, para no contar doble |
| `NEXT_PUBLIC_GSC_TOKEN` | Verificación de Google Search Console (opcional) |
| `GOOGLE_REVIEW_URL` | Enlace "Pedir reseñas" de Google Business; `/resena` redirige ahí (para QR) |
| `RESERVAS_ONLINE=0` | Apaga la reserva en línea aunque Supabase esté configurado |

### Google (en este orden)

1. Dominio propio apuntando a Vercel (y `NEXT_PUBLIC_SITE_URL` con ese dominio).
2. Google Business Profile: categoría "Ginecólogo", secundaria obstetricia. Mismo nombre, dirección y teléfono que la web.
3. Search Console: verificar y enviar `/sitemap.xml`.
4. En GTM/GA4 marcar como eventos clave `reserva_enviada`, `whatsapp_click` y `call_click`.
   Otros eventos: `reserva_click`, `directions_click`, `social_click`, `review_click`.
   Nunca se envían nombre, cédula, teléfono ni motivo de consulta.
5. Reseñas: pedirlas a todas las pacientes por igual (QR a `/resena`).

## Qué hace cada parte

- **Reserva** (`/reservar` → `POST /api/reservas`): motivo, día, hora, nombre, cédula y WhatsApp en una sola pantalla.
  Sin pago en línea. Queda "Por confirmar" hasta que el doctor la confirma.
- **Horario**: sale de `OFFICE_HOURS` en `src/constants/links.js` (única fuente: web, Google y turnos).
  Reglas de reserva (cada cuánto hay turno, anticipación) en `src/config/business.ts`. Hora de Ambato (UTC-5).
- **Panel** (`/admin`): agenda semanal, confirmar / atendida / cancelar, mensaje de WhatsApp listo para la paciente,
  bloquear días u horas, y publicaciones.
- **Publicaciones**: el doctor pega el enlace del post de Instagram/Facebook/TikTok y sube la imagen; en la web
  la tarjeta abre el post original.
- **SEO**: `src/lib/site.ts` (textos), `src/components/JsonLd.tsx` (ficha de médico), `src/app/sitemap.ts`,
  `src/app/robots.ts`, `public/og.jpg` (imagen al compartir).
- **Cookies**: GTM/GA4 solo cargan si la visita acepta (`src/components/Analytics.tsx`).
- **Base de datos**: `supabase/schema.sql` se puede ejecutar las veces que haga falta (no borra datos) y activa RLS.

## Desarrollo local

```bash
npm install
npm run dev
```

Las rutas antiguas de PayPal y transferencia (`/api/paypal/*`, `/api/appointments`, `/payment/*`) siguen en el código
pero ya no se usan desde la web.
