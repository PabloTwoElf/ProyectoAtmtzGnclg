-- =====================================================================
-- Google Calendar y avisos al instante (2026-12-11)
-- Para una base creada antes de esta fecha. Se puede ejecutar varias veces.
-- (supabase/schema.sql ya lo incluye para las instalaciones nuevas.)
--
--  · clinic_settings: ajustes del consultorio (clave → JSON). Guarda la conexión con
--    Google Calendar (el permiso va cifrado) y las claves de los avisos.
--  · push_subscriptions: dispositivos del equipo que reciben avisos de citas nuevas.
--  · Ambas solo las usa el servidor: sin acceso con la clave pública.
-- =====================================================================

CREATE TABLE IF NOT EXISTS clinic_settings (
  key VARCHAR(60) PRIMARY KEY,
  value JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS push_subscriptions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  staff_id UUID NOT NULL REFERENCES staff_users(id) ON DELETE CASCADE,
  endpoint TEXT NOT NULL UNIQUE,
  p256dh TEXT NOT NULL,
  auth TEXT NOT NULL,
  device VARCHAR(120),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_push_subscriptions_staff ON push_subscriptions (staff_id);

ALTER TABLE clinic_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE push_subscriptions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON clinic_settings, push_subscriptions FROM anon, authenticated;

NOTIFY pgrst, 'reload schema';

-- Comprobación: deben salir las dos tablas con RLS activo (true)
SELECT relname AS tabla, relrowsecurity AS rls
FROM pg_class
WHERE relname IN ('clinic_settings', 'push_subscriptions') AND relkind = 'r'
ORDER BY relname;
