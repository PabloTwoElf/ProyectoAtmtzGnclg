# GYNE-AC · Dr. Álex Criollo — Ginecólogo en Ambato

Landing, reserva de citas en línea y sistema del consultorio (agenda, historia clínica, recetas y facturación).
Next.js 14 (App Router), Tailwind, Supabase y Vercel.

- Web: https://ginecac.vercel.app (proyecto `ginecac` en Vercel, se despliega con cada push a `main`)
- Panel del doctor: `/admin` (enlace discreto "Acceso médico" en el pie de página)

## Comandos

| Comando | Qué hace |
|---|---|
| `npm run demo` | Web y panel en http://localhost:3000 con **datos de prueba** (carpeta `.data/`, sin Supabase). Usuario `doctor@demo.local` / `Demo2026!` |
| `npm run configurar` | Puesta en marcha real, una sola vez: ordena `.env.local`, crea las tablas en Supabase, crea el usuario del doctor, guarda las variables en Vercel, vuelve a desplegar y comprueba |
| `npm run configurar -- --sin-vercel` | Igual, pero solo Supabase y `.env.local` (para probar en tu PC con la base real con `npm run dev`) |
| `npm run configurar -- --clave` | Cambia la contraseña del doctor |
| `npm run configurar -- --prueba` | Muestra lo que haría, sin cambiar nada |
| `npm run usuario -- correo@x.com "Nombre" [admin\|doctor\|asistente]` | Plan B por terminal: crea un usuario o le cambia la contraseña (`--desactivar` le quita el acceso). Lo normal es hacerlo en el panel, en **Equipo** |
| `npm test` | Pruebas (turnos, obstetricia, sesiones, contraseñas, base local) |

`npm run configurar` lee tu `.env.local` aunque las variables tengan otros nombres (`SUPABASE`, `scretkey`,
`SUPABASEKEY`…) y las deja con los nombres oficiales (copia anterior en `.env.local.bak`). Crea las tablas solo si
hay `SUPABASE_ACCESS_TOKEN`; si no, copia `supabase/schema.sql` al portapapeles y abre el editor SQL de Supabase para
pegarlo. El esquema se puede ejecutar las veces que haga falta: no borra datos.

La contraseña del doctor nunca se guarda en el código ni en git: solo su hash (scrypt) en la tabla `staff_users`.

### Equipo y roles

El primer usuario (el de `npm run configurar`) es **administrador**. Desde el panel, en **Equipo → Dar acceso**, se
crea la cuenta de cada persona con su rol; el panel muestra una **contraseña temporal** una sola vez (con un botón para
copiar el mensaje y enviarlo) y, al entrar, le pide a esa persona crear la suya.

| Rol | Puede |
|---|---|
| Administrador | Todo el panel y además Equipo: dar y quitar accesos, cambiar roles, generar contraseñas temporales |
| Doctor | Todo el panel menos Equipo |
| Asistente | Agenda, pacientes (ficha, citas y cobros), facturación y publicaciones. No ve consultas, archivos ni recetas |

- Cada persona cambia su contraseña en el menú: **Cambiar contraseña** (al hacerlo se cierran sus otras sesiones).
- Quitar el acceso o cambiar un rol se aplica en menos de 30 segundos, aunque la persona tenga el panel abierto.
- Siempre queda al menos un administrador, y nadie puede quitarse el acceso ni cambiarse el rol a sí mismo.
- Los permisos están en `src/lib/auth/roles.ts` (la API y el menú usan la misma lista).
- Base creada antes del 2026-12-11: ejecuta una vez `supabase/migraciones/2026-12-11-equipo.sql` en el editor SQL.

### Google Calendar y avisos

En **Ajustes** del panel:

- **Google Calendar** (doctor y administrador): cada cita del panel y de la web se crea sola en el calendario conectado,
  se actualiza al confirmarla o atenderla y se borra si se cancela. Lleva un recordatorio antes de la cita (se elige
  cuánto antes, o se apaga). Las horas que el doctor tenga **ocupadas** en su Google Calendar no se ofrecen en la reserva
  web (también se puede apagar). En el evento van el nombre de la paciente, el servicio y su WhatsApp; nada clínico.
- **Avisos de citas nuevas** (todos): un aviso al instante en el celular o la computadora cuando alguien reserva desde la
  web. Cada persona lo enciende o apaga en cada dispositivo y puede mandarse un aviso de prueba. En iPhone primero hay que
  añadir el panel a la pantalla de inicio.

Puesta en marcha (una vez):

1. Google Cloud → **APIs y servicios**: activa la *Google Calendar API* y crea un **ID de cliente de OAuth** de tipo
   *Aplicación web* con la URI de redireccionamiento `https://ginecac.vercel.app/api/admin/google/callback`
   (y `http://localhost:3000/api/admin/google/callback` para probar en la PC). En la pantalla de consentimiento añade el
   permiso `.../auth/calendar.events` y publícala **En producción** (si queda en *Prueba*, Google corta la conexión a los 7 días).
2. `npm run google`: pide el Client ID y el Client Secret (oculto), los comprueba con Google, los guarda en `.env.local`
   y en Vercel y vuelve a desplegar.
3. El doctor entra a **Ajustes → Conectar con Google**. Las citas ya agendadas se envían en ese momento.

Base creada antes del 2026-12-11: ejecuta una vez `supabase/migraciones/2026-12-11-google-y-avisos.sql`. Los avisos no
necesitan configuración: sus claves se generan solas y se guardan cifradas en la base. Si Google falla, la cita se guarda
igual y el error se ve en Ajustes.

## Rutas

**Públicas**

| Ruta | |
|---|---|
| `/` | Landing. Los botones "Reservar cita" abren la reserva en una ventana sobre la misma página |
| `/reservar` | Reserva en una pantalla: motivo, día, hora, nombre, cédula y WhatsApp. Queda pendiente y ofrece confirmar por WhatsApp |
| `/resena` | Redirige a las reseñas de Google (para el QR) |
| `/privacidad` | Aviso de privacidad |

**Panel del doctor** (todas protegidas: sin sesión llevan a `/admin/login`)

| Ruta | |
|---|---|
| `/admin/login` | Entrada con correo y contraseña (sesión firmada de 12 h, límite de intentos) |
| `/admin/dashboard` | Citas de hoy, pacientes registradas, ingresos del mes, recetas emitidas; gráficas de la semana y próximas citas |
| `/admin/agenda` | Vistas día, semana y mes. Estados pendiente / confirmada / atendida / cancelada, bloqueo de horas, recordatorio por WhatsApp |
| `/admin/pacientes` | Lista con búsqueda (nombre, cédula, teléfono), embarazadas y archivadas |
| `/admin/pacientes/[id]` | Historia clínica: datos, antecedentes, G-P-A-C, FUM → FPP y semanas, consultas (signos vitales, examen, CIE-10, plan), archivos (ecografías, PDF), recetas, cobros y citas |
| `/admin/recetas` | Recetas con varios medicamentos, plantillas, PDF con membrete GYNE-AC y envío por WhatsApp |
| `/admin/facturacion` | Cobros (efectivo / transferencia / tarjeta, pagado / pendiente), caja diaria y mensual con filtro de fechas, datos de facturación, pre-factura PDF, exportar CSV |
| `/admin/publicaciones` | Publicaciones de Instagram/Facebook que se muestran en la web |
| `/admin/equipo` | Solo administradores: quién entra al panel, con qué rol, y dar o quitar accesos |
| `/admin/ajustes` | Google Calendar (doctor y administrador) y avisos de citas nuevas en cada dispositivo |

**API**: públicas `/api/services`, `/api/availability`, `/api/reservas`, `/api/posts`; del panel `/api/admin/*`
(requieren sesión y que la petición venga del mismo sitio).

## Dónde se guardan los datos

`src/lib/data-mode.ts` decide solo:

- **supabase**: hay `NEXT_PUBLIC_SUPABASE_URL` y `SUPABASE_SERVICE_ROLE_KEY` → base real.
- **local**: en tu PC sin esas claves (o con `DATA_MODE=local`) → JSON en `.data/` con pacientes de prueba.
- **off**: en Vercel sin Supabase → panel apagado; la web sigue funcionando con WhatsApp.

Las páginas usan un único repositorio (`src/server/db`) con dos implementaciones, Supabase y local, que se
comportan igual. Las tablas tienen RLS activado: solo el servidor (clave secreta) lee datos clínicos; el navegador
nunca recibe esa clave. Los archivos clínicos van a un bucket privado (`clinical-files`) y se abren con enlaces
firmados que caducan en 2 minutos.

## Variables de entorno

Ver [.env.example](.env.example). Las imprescindibles en Vercel (las pone `npm run configurar`):

| Variable | Para qué |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | URL del proyecto de Supabase |
| `SUPABASE_SERVICE_ROLE_KEY` | Clave secreta de Supabase (solo servidor) |
| `AUTH_SECRET` | Firma de las sesiones del panel (32+ caracteres) |
| `NEXT_PUBLIC_SITE_URL` | Dominio público (canonical, sitemap, JSON-LD) |

Opcionales: `NEXT_PUBLIC_GTM_ID`, `NEXT_PUBLIC_GA_ID`, `NEXT_PUBLIC_GSC_TOKEN`, `GOOGLE_REVIEW_URL`,
`RESERVAS_ONLINE=0`, `NEXT_PUBLIC_DOCTOR_REGISTRO` (encabezado de la pre-factura; la receta ya lo trae en el membrete), `SRI_RUC`, `SRI_RAZON_SOCIAL`,
`SRI_ESTABLECIMIENTO`, `SRI_PUNTO_EMISION`, `SRI_AMBIENTE`, `SRI_PROVIDER`.

## Facturación electrónica (SRI)

Hoy el sistema hace pre-facturas (PDF interno, sin validez tributaria) y ya calcula la clave de acceso de 49 dígitos.
Para emitir facturas autorizadas, implementa `SriProvider` en `src/server/sri/index.ts` con la API del proveedor
elegido y actívalo con `SRI_PROVIDER`. El botón "Emitir factura SRI" del panel ya llama a ese servicio.

## Google (en este orden)

1. Dominio propio apuntando a Vercel (y `NEXT_PUBLIC_SITE_URL` con ese dominio).
2. Google Business Profile: categoría "Ginecólogo", secundaria obstetricia. Mismo nombre, dirección y teléfono que la web.
3. Search Console: verificar y enviar `/sitemap.xml`.
4. En GTM/GA4 marcar como eventos clave `reserva_enviada`, `whatsapp_click` y `call_click`.
   Otros eventos: `reserva_click`, `directions_click`, `social_click`, `review_click`.
   Nunca se envían nombre, cédula, teléfono ni motivo de consulta.
5. Reseñas: pedirlas a todas las pacientes por igual (QR a `/resena`).

## Dónde cambiar cosas

- Horario: `OFFICE_HOURS` en `src/constants/links.js` (única fuente: web, Google y turnos). Reglas de reserva en
  `src/config/business.ts`. Hora de Ambato (UTC-5).
- Datos del doctor y del emisor (recetas, pre-facturas): `src/config/clinic.ts`.
- Catálogos (CIE-10 frecuentes, medicamentos): `src/lib/medical/catalogs.ts`.
- Textos SEO: `src/lib/site.ts`, `src/components/JsonLd.tsx`, `src/app/sitemap.ts`.
- Cookies: GTM/GA4 solo cargan si la visita acepta (`src/components/Analytics.tsx`).
