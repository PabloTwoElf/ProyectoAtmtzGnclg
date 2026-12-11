-- =====================================================================
-- Equipo y roles (2026-12-11)
-- Para una base creada antes de esta fecha. Se puede ejecutar varias veces.
-- (supabase/schema.sql ya lo incluye para las instalaciones nuevas.)
--
--  · Rol nuevo "admin": todo el panel y además Equipo (dar y quitar accesos).
--  · must_change_password: quien entra con una contraseña temporal debe crear la suya.
--  · Si todavía no hay administrador, lo es el primer usuario creado.
-- =====================================================================

ALTER TABLE staff_users ADD COLUMN IF NOT EXISTS must_change_password BOOLEAN NOT NULL DEFAULT false;

ALTER TABLE staff_users DROP CONSTRAINT IF EXISTS staff_users_role_check;
ALTER TABLE staff_users ADD CONSTRAINT staff_users_role_check CHECK (role IN ('admin', 'doctor', 'asistente'));

UPDATE staff_users SET role = 'admin'
WHERE id = (SELECT id FROM staff_users ORDER BY created_at LIMIT 1)
  AND NOT EXISTS (SELECT 1 FROM staff_users WHERE role = 'admin');

-- Comprobación: debe salir tu cuenta con role = admin
SELECT email, name, role, active, must_change_password FROM staff_users ORDER BY created_at;
