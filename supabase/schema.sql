-- =====================================================================
-- GYNE-AC · Sistema del consultorio (Supabase / PostgreSQL)
--
-- Cómo usarlo: Supabase > SQL Editor > New query > pegar TODO > Run.
-- (npm run configurar lo copia al portapapeles y abre el editor.)
--
-- Se puede ejecutar las veces que quieras: crea lo que falta, actualiza
-- lo que ya existe y NUNCA borra datos.
--
-- Seguridad: la web habla con la base SOLO desde el servidor (service role).
-- RLS está activo en todas las tablas y la clave pública (anon) no puede
-- leer pacientes, historias clínicas, recetas ni cobros.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 0. Enumeraciones de la agenda (heredadas de la versión anterior)
-- ---------------------------------------------------------------------
-- En una base nueva se crean con todos sus valores; en una antigua se agregan los que falten.
-- (Un valor agregado con ADD VALUE no se puede usar en la misma ejecución: por eso aquí no se usa.)
DO $$ BEGIN
  CREATE TYPE appointment_status AS ENUM ('PENDING', 'CONFIRMED', 'CANCELLED', 'EXPIRED', 'AWAITING_TRANSFER', 'COMPLETED');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
ALTER TYPE appointment_status ADD VALUE IF NOT EXISTS 'COMPLETED';

DO $$ BEGIN
  CREATE TYPE payment_method AS ENUM ('PAYPAL', 'TRANSFER', 'EN_CONSULTORIO');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
ALTER TYPE payment_method ADD VALUE IF NOT EXISTS 'EN_CONSULTORIO';

DO $$ BEGIN
  CREATE TYPE gender_type AS ENUM ('M', 'F', 'OTRO');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- updated_at automático
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$;

-- ---------------------------------------------------------------------
-- 1. Equipo del consultorio (usuarios del panel /admin)
--    Las contraseñas se guardan con scrypt (nunca en texto plano).
--    El primer usuario (administrador) lo crea: npm run configurar
--    Los demás se dan de alta en el panel: Equipo → Dar acceso.
--    Roles: admin (todo + equipo) · doctor (todo menos equipo) ·
--           asistente (sin consultas, archivos ni recetas)
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS staff_users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email VARCHAR(255) NOT NULL UNIQUE,
  name VARCHAR(120) NOT NULL,
  role VARCHAR(20) NOT NULL DEFAULT 'doctor',
  password_hash TEXT NOT NULL,
  must_change_password BOOLEAN NOT NULL DEFAULT false,
  active BOOLEAN NOT NULL DEFAULT true,
  last_login_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Bases creadas con una versión anterior (igual que supabase/migraciones/2026-12-11-equipo.sql)
ALTER TABLE staff_users ADD COLUMN IF NOT EXISTS must_change_password BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE staff_users DROP CONSTRAINT IF EXISTS staff_users_role_check;
ALTER TABLE staff_users ADD CONSTRAINT staff_users_role_check CHECK (role IN ('admin', 'doctor', 'asistente'));
-- Si todavía no hay administrador, lo es el primer usuario creado
UPDATE staff_users SET role = 'admin'
WHERE id = (SELECT id FROM staff_users ORDER BY created_at LIMIT 1)
  AND NOT EXISTS (SELECT 1 FROM staff_users WHERE role = 'admin');
DO $$ BEGIN
  ALTER TABLE staff_users ADD CONSTRAINT staff_users_email_lower CHECK (email = lower(email));
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- ---------------------------------------------------------------------
-- 2. Pacientes (historia clínica: datos, antecedentes y gineco-obstétricos)
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS patients (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  cedula VARCHAR(20) NOT NULL UNIQUE,
  first_name VARCHAR(100) NOT NULL,
  last_name VARCHAR(100) NOT NULL,
  birth_date DATE,
  gender gender_type,
  email VARCHAR(255),
  phone VARCHAR(20) NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Versiones anteriores: cédula de 10 y teléfono de 15 → pasaportes y +593…
ALTER TABLE patients ALTER COLUMN cedula TYPE VARCHAR(20);
ALTER TABLE patients ALTER COLUMN phone TYPE VARCHAR(20);
ALTER TABLE patients ALTER COLUMN birth_date DROP NOT NULL;
ALTER TABLE patients ALTER COLUMN gender DROP NOT NULL;
ALTER TABLE patients ALTER COLUMN email DROP NOT NULL;

ALTER TABLE patients ADD COLUMN IF NOT EXISTS id_type VARCHAR(10) NOT NULL DEFAULT 'CEDULA';
ALTER TABLE patients ADD COLUMN IF NOT EXISTS address TEXT;
ALTER TABLE patients ADD COLUMN IF NOT EXISTS blood_type VARCHAR(3);
ALTER TABLE patients ADD COLUMN IF NOT EXISTS allergies TEXT;
ALTER TABLE patients ADD COLUMN IF NOT EXISTS personal_history TEXT;
ALTER TABLE patients ADD COLUMN IF NOT EXISTS surgical_history TEXT;
ALTER TABLE patients ADD COLUMN IF NOT EXISTS family_history TEXT;
-- Gineco-obstétricos
ALTER TABLE patients ADD COLUMN IF NOT EXISTS menarche_age SMALLINT;
ALTER TABLE patients ADD COLUMN IF NOT EXISTS cycles VARCHAR(100);
ALTER TABLE patients ADD COLUMN IF NOT EXISTS contraception VARCHAR(200);
ALTER TABLE patients ADD COLUMN IF NOT EXISTS gestas SMALLINT NOT NULL DEFAULT 0;
ALTER TABLE patients ADD COLUMN IF NOT EXISTS partos SMALLINT NOT NULL DEFAULT 0;
ALTER TABLE patients ADD COLUMN IF NOT EXISTS abortos SMALLINT NOT NULL DEFAULT 0;
ALTER TABLE patients ADD COLUMN IF NOT EXISTS cesareas SMALLINT NOT NULL DEFAULT 0;
ALTER TABLE patients ADD COLUMN IF NOT EXISTS fum DATE;               -- fecha de última menstruación
ALTER TABLE patients ADD COLUMN IF NOT EXISTS fpp_eco DATE;           -- FPP corregida por ecografía
ALTER TABLE patients ADD COLUMN IF NOT EXISTS pregnant BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE patients ADD COLUMN IF NOT EXISTS last_pap DATE;          -- último Papanicolaou
ALTER TABLE patients ADD COLUMN IF NOT EXISTS notes TEXT;
ALTER TABLE patients ADD COLUMN IF NOT EXISTS archived_at TIMESTAMPTZ;
-- Texto de búsqueda (minúsculas y sin tildes), lo llena un trigger
ALTER TABLE patients ADD COLUMN IF NOT EXISTS search_text TEXT;

DO $$ BEGIN
  ALTER TABLE patients ADD CONSTRAINT patients_id_type_check CHECK (id_type IN ('CEDULA', 'PASAPORTE'));
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  ALTER TABLE patients ADD CONSTRAINT patients_counts_check
    CHECK (gestas BETWEEN 0 AND 30 AND partos BETWEEN 0 AND 30 AND abortos BETWEEN 0 AND 30 AND cesareas BETWEEN 0 AND 30);
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  ALTER TABLE patients ADD CONSTRAINT patients_blood_type_check
    CHECK (blood_type IS NULL OR blood_type IN ('O+', 'O-', 'A+', 'A-', 'B+', 'B-', 'AB+', 'AB-'));
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

CREATE OR REPLACE FUNCTION patients_search_text()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  NEW.search_text := translate(
    lower(
      coalesce(NEW.first_name, '') || ' ' || coalesce(NEW.last_name, '') || ' ' ||
      coalesce(NEW.cedula, '') || ' ' || coalesce(NEW.phone, '') || ' ' ||
      -- el celular también como lo escribe la gente: 0991234567
      CASE WHEN NEW.phone LIKE '+593%' THEN '0' || substr(NEW.phone, 5) ELSE '' END
    ),
    'áéíóúüñàèìòùäëïö',
    'aeiouunaeiouaeio'
  );
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS patients_search_text ON patients;
CREATE TRIGGER patients_search_text
  BEFORE INSERT OR UPDATE ON patients
  FOR EACH ROW EXECUTE FUNCTION patients_search_text();

-- Rellena el texto de búsqueda de las pacientes que ya existían
UPDATE patients SET first_name = first_name WHERE search_text IS NULL;

CREATE INDEX IF NOT EXISTS idx_patients_cedula ON patients (cedula);
CREATE INDEX IF NOT EXISTS idx_patients_names ON patients (last_name, first_name);
CREATE INDEX IF NOT EXISTS idx_patients_pregnant ON patients (pregnant) WHERE pregnant AND archived_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_patients_created ON patients (created_at);

DROP TRIGGER IF EXISTS update_patients_updated_at ON patients;
CREATE TRIGGER update_patients_updated_at
  BEFORE UPDATE ON patients
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- ---------------------------------------------------------------------
-- 3. Servicios (motivos de consulta y precios)
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS services (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name VARCHAR(255) NOT NULL,
  description TEXT,
  duration_minutes INTEGER NOT NULL,
  price_usd DECIMAL(10, 2) NOT NULL,
  is_active BOOLEAN DEFAULT true,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

DROP TRIGGER IF EXISTS update_services_updated_at ON services;
CREATE TRIGGER update_services_updated_at
  BEFORE UPDATE ON services
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- ---------------------------------------------------------------------
-- 4. Agenda: citas y horarios bloqueados
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS appointments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  service_id UUID NOT NULL REFERENCES services(id),
  patient_id UUID NOT NULL REFERENCES patients(id),
  patient_notes TEXT,                      -- motivo que escribe la paciente / notas internas
  contact_name VARCHAR(200),               -- nombre y WhatsApp usados en la reserva web
  contact_phone VARCHAR(20),
  start_at TIMESTAMPTZ NOT NULL,
  end_at TIMESTAMPTZ NOT NULL,
  status appointment_status NOT NULL DEFAULT 'PENDING',
  payment_method payment_method NOT NULL,   -- la web y el panel guardan EN_CONSULTORIO
  -- Campos del flujo anterior de pagos en línea (ya no se usan; se conservan por los datos viejos)
  paypal_order_id VARCHAR(255),
  paypal_capture_id VARCHAR(255),
  transfer_reference VARCHAR(255),
  transfer_receipt_url TEXT,
  approved_by VARCHAR(255),
  approved_at TIMESTAMPTZ,
  calendar_event_id VARCHAR(255),
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  CONSTRAINT valid_time_range CHECK (end_at > start_at)
);

ALTER TABLE appointments ADD COLUMN IF NOT EXISTS contact_name VARCHAR(200);
ALTER TABLE appointments ADD COLUMN IF NOT EXISTS contact_phone VARCHAR(20);

-- Impide dos citas activas que empiecen a la misma hora
CREATE UNIQUE INDEX IF NOT EXISTS idx_no_double_booking
  ON appointments (start_at)
  WHERE status IN ('PENDING', 'CONFIRMED', 'AWAITING_TRANSFER');

CREATE INDEX IF NOT EXISTS idx_appointments_date ON appointments (start_at);
CREATE INDEX IF NOT EXISTS idx_appointments_status ON appointments (status);
CREATE INDEX IF NOT EXISTS idx_appointments_patient ON appointments (patient_id, start_at DESC);

DROP TRIGGER IF EXISTS update_appointments_updated_at ON appointments;
CREATE TRIGGER update_appointments_updated_at
  BEFORE UPDATE ON appointments
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TABLE IF NOT EXISTS blocked_slots (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  start_at TIMESTAMPTZ NOT NULL,
  end_at TIMESTAMPTZ NOT NULL,
  reason VARCHAR(200),
  created_at TIMESTAMPTZ DEFAULT NOW(),
  CONSTRAINT blocked_valid_range CHECK (end_at > start_at)
);

CREATE INDEX IF NOT EXISTS idx_blocked_slots_range ON blocked_slots (start_at, end_at);

-- ---------------------------------------------------------------------
-- 5. Evoluciones (una por consulta) y archivos clínicos
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS evolutions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  patient_id UUID NOT NULL REFERENCES patients(id) ON DELETE RESTRICT,
  appointment_id UUID REFERENCES appointments(id) ON DELETE SET NULL,
  visit_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  reason TEXT NOT NULL,                              -- motivo de consulta
  vitals JSONB NOT NULL DEFAULT '{}'::jsonb,         -- PA, FC, FR, T°, SpO2, peso, talla, FCF, AU
  physical_exam TEXT,
  diagnoses JSONB NOT NULL DEFAULT '[]'::jsonb,      -- [{ "code": "Z34.0", "description": "…" }] (CIE-10)
  plan TEXT,
  created_by VARCHAR(255),                           -- correo de quien la registró
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  CONSTRAINT evolutions_vitals_object CHECK (jsonb_typeof(vitals) = 'object'),
  CONSTRAINT evolutions_diagnoses_array CHECK (jsonb_typeof(diagnoses) = 'array')
);

CREATE INDEX IF NOT EXISTS idx_evolutions_patient ON evolutions (patient_id, visit_at DESC);
CREATE INDEX IF NOT EXISTS idx_evolutions_appointment ON evolutions (appointment_id);

DROP TRIGGER IF EXISTS update_evolutions_updated_at ON evolutions;
CREATE TRIGGER update_evolutions_updated_at
  BEFORE UPDATE ON evolutions
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TABLE IF NOT EXISTS attachments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  patient_id UUID NOT NULL REFERENCES patients(id) ON DELETE RESTRICT,
  evolution_id UUID REFERENCES evolutions(id) ON DELETE SET NULL,
  kind VARCHAR(20) NOT NULL DEFAULT 'OTRO',
  file_name VARCHAR(255) NOT NULL,
  mime_type VARCHAR(100) NOT NULL,
  size_bytes INTEGER NOT NULL,
  storage_path TEXT NOT NULL UNIQUE,                 -- ruta en el bucket privado "clinical-files"
  description VARCHAR(300),
  created_at TIMESTAMPTZ DEFAULT NOW(),
  CONSTRAINT attachments_kind_check CHECK (kind IN ('ECOGRAFIA', 'EXAMEN', 'OTRO')),
  CONSTRAINT attachments_size_check CHECK (size_bytes BETWEEN 0 AND 10485760)
);

CREATE INDEX IF NOT EXISTS idx_attachments_patient ON attachments (patient_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_attachments_evolution ON attachments (evolution_id);

-- Última consulta de cada paciente (para la lista de pacientes)
CREATE OR REPLACE VIEW patient_last_visits
WITH (security_invoker = true) AS
SELECT patient_id, MAX(visit_at) AS last_visit
FROM evolutions
GROUP BY patient_id;

-- ---------------------------------------------------------------------
-- 6. Recetas y plantillas
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS prescriptions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  folio BIGINT GENERATED BY DEFAULT AS IDENTITY UNIQUE,   -- R-000001
  patient_id UUID NOT NULL REFERENCES patients(id) ON DELETE RESTRICT,
  evolution_id UUID REFERENCES evolutions(id) ON DELETE SET NULL,
  issued_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  diagnosis VARCHAR(300),
  items JSONB NOT NULL DEFAULT '[]'::jsonb,               -- [{ medication, quantity, dose, frequency, duration }]
  instructions TEXT,
  next_visit DATE,
  created_by VARCHAR(255),
  created_at TIMESTAMPTZ DEFAULT NOW(),
  CONSTRAINT prescriptions_items_array CHECK (
    CASE WHEN jsonb_typeof(items) = 'array' THEN jsonb_array_length(items) BETWEEN 1 AND 20 ELSE false END
  )
);

CREATE INDEX IF NOT EXISTS idx_prescriptions_patient ON prescriptions (patient_id, issued_at DESC);
CREATE INDEX IF NOT EXISTS idx_prescriptions_issued ON prescriptions (issued_at DESC);

CREATE TABLE IF NOT EXISTS prescription_templates (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name VARCHAR(80) NOT NULL,
  diagnosis VARCHAR(300),
  items JSONB NOT NULL DEFAULT '[]'::jsonb,
  instructions TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  CONSTRAINT templates_items_array CHECK (jsonb_typeof(items) = 'array')
);

DROP TRIGGER IF EXISTS update_templates_updated_at ON prescription_templates;
CREATE TRIGGER update_templates_updated_at
  BEFORE UPDATE ON prescription_templates
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- ---------------------------------------------------------------------
-- 7. Cobros y facturación (pre-factura + datos para el SRI)
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS charges (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  folio BIGINT GENERATED BY DEFAULT AS IDENTITY UNIQUE,   -- C-000001
  patient_id UUID REFERENCES patients(id) ON DELETE SET NULL,
  appointment_id UUID REFERENCES appointments(id) ON DELETE SET NULL,
  concept VARCHAR(200) NOT NULL,
  amount NUMERIC(10, 2) NOT NULL,
  method VARCHAR(20) NOT NULL,
  status VARCHAR(20) NOT NULL DEFAULT 'PAGADO',
  charged_on DATE NOT NULL DEFAULT ((NOW() AT TIME ZONE 'America/Guayaquil')::date),
  paid_at TIMESTAMPTZ,
  notes TEXT,
  -- { idType, idNumber, name, address, email, phone } (RUC/cédula, razón social, dirección, correo)
  billing JSONB,
  invoice_status VARCHAR(20) NOT NULL DEFAULT 'SIN_FACTURA',
  sri_access_key VARCHAR(49),                             -- clave de acceso de 49 dígitos
  sri_authorization VARCHAR(64),
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  CONSTRAINT charges_amount_check CHECK (amount > 0 AND amount <= 100000),
  CONSTRAINT charges_method_check CHECK (method IN ('EFECTIVO', 'TRANSFERENCIA', 'TARJETA')),
  CONSTRAINT charges_status_check CHECK (status IN ('PAGADO', 'PENDIENTE')),
  CONSTRAINT charges_invoice_check CHECK (invoice_status IN ('SIN_FACTURA', 'AUTORIZADA', 'RECHAZADA')),
  CONSTRAINT charges_billing_object CHECK (billing IS NULL OR jsonb_typeof(billing) = 'object')
);

CREATE INDEX IF NOT EXISTS idx_charges_date ON charges (charged_on DESC, folio DESC);
CREATE INDEX IF NOT EXISTS idx_charges_patient ON charges (patient_id);

DROP TRIGGER IF EXISTS update_charges_updated_at ON charges;
CREATE TRIGGER update_charges_updated_at
  BEFORE UPDATE ON charges
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- ---------------------------------------------------------------------
-- 8. Publicaciones de redes sociales que se muestran en la web
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS posts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  image_path TEXT NOT NULL,      -- objeto en el bucket público "posts"
  image_url TEXT NOT NULL,       -- URL pública de la imagen
  caption VARCHAR(280),
  link_url TEXT,                 -- publicación original (Instagram, Facebook, TikTok, YouTube)
  network VARCHAR(20),
  is_active BOOLEAN DEFAULT true,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE posts ADD COLUMN IF NOT EXISTS link_url TEXT;
ALTER TABLE posts ADD COLUMN IF NOT EXISTS network VARCHAR(20);

CREATE INDEX IF NOT EXISTS idx_posts_active_created ON posts (is_active, created_at DESC);

-- Métricas diarias (opcional, de la versión anterior)
CREATE TABLE IF NOT EXISTS daily_metrics (
  date DATE PRIMARY KEY,
  total_appointments INTEGER DEFAULT 0,
  confirmed_appointments INTEGER DEFAULT 0,
  pending_appointments INTEGER DEFAULT 0,
  revenue_usd DECIMAL(10, 2) DEFAULT 0,
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Ajustes del consultorio (clave → JSON): conexión con Google Calendar (permiso cifrado),
-- claves de los avisos, etc. Solo los usa el servidor.
CREATE TABLE IF NOT EXISTS clinic_settings (
  key VARCHAR(60) PRIMARY KEY,
  value JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Dispositivos del equipo que reciben avisos al instante (Web Push)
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

-- ---------------------------------------------------------------------
-- 9. Almacenamiento de archivos
--    clinical-files: PRIVADO (ecografías y exámenes; se ven con enlaces firmados de 2 minutos)
--    posts:          público (imágenes de las publicaciones de la web)
-- ---------------------------------------------------------------------
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES
  ('clinical-files', 'clinical-files', false, 5242880, ARRAY['image/jpeg', 'image/png', 'image/webp', 'application/pdf']),
  ('posts', 'posts', true, 5242880, ARRAY['image/jpeg', 'image/png', 'image/webp'])
ON CONFLICT (id) DO UPDATE
SET public = EXCLUDED.public,
    file_size_limit = EXCLUDED.file_size_limit,
    allowed_mime_types = EXCLUDED.allowed_mime_types;

-- ---------------------------------------------------------------------
-- 10. Seguridad (RLS)
--   · Todas las tablas con RLS activo.
--   · La clave pública (anon) y los usuarios de Supabase Auth no tienen acceso
--     a datos clínicos: no hay políticas para ellos y se les quitan los permisos.
--   · Solo servicios activos y publicaciones activas son de lectura pública.
--   · El servidor de la web usa la service role key (salta RLS) y controla el
--     acceso con la sesión del panel.
-- ---------------------------------------------------------------------
ALTER TABLE staff_users ENABLE ROW LEVEL SECURITY;
ALTER TABLE patients ENABLE ROW LEVEL SECURITY;
ALTER TABLE services ENABLE ROW LEVEL SECURITY;
ALTER TABLE appointments ENABLE ROW LEVEL SECURITY;
ALTER TABLE blocked_slots ENABLE ROW LEVEL SECURITY;
ALTER TABLE evolutions ENABLE ROW LEVEL SECURITY;
ALTER TABLE attachments ENABLE ROW LEVEL SECURITY;
ALTER TABLE prescriptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE prescription_templates ENABLE ROW LEVEL SECURITY;
ALTER TABLE charges ENABLE ROW LEVEL SECURITY;
ALTER TABLE posts ENABLE ROW LEVEL SECURITY;
ALTER TABLE daily_metrics ENABLE ROW LEVEL SECURITY;
ALTER TABLE clinic_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE push_subscriptions ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON staff_users, patients, appointments, blocked_slots, evolutions, attachments,
  prescriptions, prescription_templates, charges, daily_metrics, clinic_settings, push_subscriptions FROM anon, authenticated;
REVOKE ALL ON patient_last_visits FROM anon, authenticated;
REVOKE ALL ON services, posts FROM anon, authenticated;
GRANT SELECT ON services, posts TO anon, authenticated;

DROP POLICY IF EXISTS "Servicios activos visibles" ON services;
CREATE POLICY "Servicios activos visibles" ON services
  FOR SELECT TO anon, authenticated
  USING (is_active = true);

DROP POLICY IF EXISTS "Publicaciones activas visibles" ON posts;
CREATE POLICY "Publicaciones activas visibles" ON posts
  FOR SELECT TO anon, authenticated
  USING (is_active = true);

-- ---------------------------------------------------------------------
-- 11. Datos iniciales: servicios (solo si la tabla está vacía).
--     Ajusta nombres y precios en Table Editor > services.
-- ---------------------------------------------------------------------
INSERT INTO services (name, description, duration_minutes, price_usd)
SELECT v.name, v.description, v.duration_minutes, v.price_usd
FROM (VALUES
  ('Control prenatal de embarazo normal y alto riesgo', 'Seguimiento del embarazo normal y del embarazo de alto riesgo', 30, 75.00),
  ('Consulta ginecológica', 'Valoración ginecológica completa', 30, 50.00),
  ('Papanicolaou y colposcopía', 'Prevención del cáncer de cuello uterino', 30, 40.00),
  ('Cirugía ginecológica', 'Valoración y planificación de la cirugía ginecológica', 30, 50.00),
  ('Valoración para parto y cesárea', 'Planificación del parto normal o de la cesárea humanizada', 30, 50.00)
) AS v(name, description, duration_minutes, price_usd)
WHERE NOT EXISTS (SELECT 1 FROM services);

-- Plantillas de receta de ejemplo (solo si no hay ninguna)
INSERT INTO prescription_templates (name, diagnosis, items, instructions)
SELECT v.name, v.diagnosis, v.items::jsonb, v.instructions
FROM (VALUES
  (
    'Control prenatal · 1.er trimestre',
    'Z34.0 Supervisión de primer embarazo normal',
    '[{"medication":"Ácido fólico 1 mg tabletas","quantity":"30 (treinta)","dose":"1 tableta","frequency":"cada 24 horas","duration":"30 días"},{"medication":"Multivitamínico prenatal cápsulas","quantity":"30 (treinta)","dose":"1 cápsula","frequency":"cada 24 horas","duration":"30 días"}]',
    'Dieta balanceada, hidratación abundante. Acudir por emergencia si presenta sangrado, dolor abdominal intenso o fiebre.'
  ),
  (
    'Vaginosis bacteriana',
    'N76.0 Vaginitis aguda',
    '[{"medication":"Metronidazol 500 mg tabletas","quantity":"14 (catorce)","dose":"1 tableta","frequency":"cada 12 horas","duration":"7 días"}]',
    'No consumir alcohol durante el tratamiento y hasta 3 días después. Evitar duchas vaginales.'
  )
) AS v(name, diagnosis, items, instructions)
WHERE NOT EXISTS (SELECT 1 FROM prescription_templates);

-- Fin. Recarga el esquema de la API (Supabase lo hace solo en unos segundos).
NOTIFY pgrst, 'reload schema';
