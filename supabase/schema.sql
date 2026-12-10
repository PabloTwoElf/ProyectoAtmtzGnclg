-- =====================================================================
-- Base de datos del consultorio (Supabase / PostgreSQL)
--
-- Supabase > SQL Editor > New query > pegar TODO este archivo > Run.
-- Se puede ejecutar varias veces: crea lo que falta, actualiza lo que ya
-- existe y NO borra datos.
-- =====================================================================

-- ---------------------------------------------------------------------
-- Enumeraciones
-- ---------------------------------------------------------------------
DO $$ BEGIN
  CREATE TYPE appointment_status AS ENUM ('PENDING', 'CONFIRMED', 'CANCELLED', 'EXPIRED', 'AWAITING_TRANSFER');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
-- Cita ya atendida
ALTER TYPE appointment_status ADD VALUE IF NOT EXISTS 'COMPLETED';

DO $$ BEGIN
  CREATE TYPE payment_method AS ENUM ('PAYPAL', 'TRANSFER');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
-- Reserva web sin pago en línea: se paga en el consultorio
ALTER TYPE payment_method ADD VALUE IF NOT EXISTS 'EN_CONSULTORIO';

DO $$ BEGIN
  CREATE TYPE gender_type AS ENUM ('M', 'F', 'OTRO');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- ---------------------------------------------------------------------
-- Pacientes
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS patients (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  cedula VARCHAR(10) NOT NULL UNIQUE,
  first_name VARCHAR(100) NOT NULL,
  last_name VARCHAR(100) NOT NULL,
  birth_date DATE,
  gender gender_type,
  email VARCHAR(255),
  phone VARCHAR(15) NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- La reserva rápida solo pide nombre, cédula y WhatsApp
ALTER TABLE patients ALTER COLUMN birth_date DROP NOT NULL;
ALTER TABLE patients ALTER COLUMN gender DROP NOT NULL;
ALTER TABLE patients ALTER COLUMN email DROP NOT NULL;

CREATE INDEX IF NOT EXISTS idx_patients_cedula ON patients (cedula);
CREATE INDEX IF NOT EXISTS idx_patients_email ON patients (email);

-- ---------------------------------------------------------------------
-- Servicios (motivos de consulta que se ofrecen al reservar)
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS services (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name VARCHAR(255) NOT NULL,
  description TEXT,
  duration_minutes INTEGER NOT NULL,
  price_usd DECIMAL(10, 2) NOT NULL,
  is_active BOOLEAN DEFAULT true,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- ---------------------------------------------------------------------
-- Citas
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS appointments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  service_id UUID NOT NULL REFERENCES services(id),
  patient_id UUID NOT NULL REFERENCES patients(id),

  -- Motivo o comentario que escribe la paciente
  patient_notes TEXT,

  -- Nombre y WhatsApp con los que se hizo esta reserva
  contact_name VARCHAR(200),
  contact_phone VARCHAR(20),

  -- Fecha y hora
  start_at TIMESTAMP WITH TIME ZONE NOT NULL,
  end_at TIMESTAMP WITH TIME ZONE NOT NULL,

  -- Estado y pago
  status appointment_status NOT NULL DEFAULT 'PENDING',
  payment_method payment_method NOT NULL,

  -- PayPal
  paypal_order_id VARCHAR(255),
  paypal_capture_id VARCHAR(255),

  -- Transferencia bancaria
  transfer_reference VARCHAR(255),
  transfer_receipt_url TEXT,
  approved_by VARCHAR(255),
  approved_at TIMESTAMP WITH TIME ZONE,

  -- Google Calendar
  calendar_event_id VARCHAR(255),

  -- Auditoría
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),

  CONSTRAINT valid_time_range CHECK (end_at > start_at)
);

ALTER TABLE appointments ADD COLUMN IF NOT EXISTS contact_name VARCHAR(200);
ALTER TABLE appointments ADD COLUMN IF NOT EXISTS contact_phone VARCHAR(20);

-- Impide dos citas activas a la misma hora
CREATE UNIQUE INDEX IF NOT EXISTS idx_no_double_booking
ON appointments (start_at)
WHERE status IN ('PENDING', 'CONFIRMED', 'AWAITING_TRANSFER');

CREATE INDEX IF NOT EXISTS idx_appointments_date ON appointments (start_at);
CREATE INDEX IF NOT EXISTS idx_appointments_status ON appointments (status);
CREATE INDEX IF NOT EXISTS idx_appointments_patient ON appointments (patient_id);
CREATE INDEX IF NOT EXISTS idx_appointments_paypal_order ON appointments (paypal_order_id);

-- ---------------------------------------------------------------------
-- Horarios bloqueados por el doctor (vacaciones, cirugías, congresos…)
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS blocked_slots (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  start_at TIMESTAMP WITH TIME ZONE NOT NULL,
  end_at TIMESTAMP WITH TIME ZONE NOT NULL,
  reason VARCHAR(200),
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  CONSTRAINT blocked_valid_range CHECK (end_at > start_at)
);

CREATE INDEX IF NOT EXISTS idx_blocked_slots_range ON blocked_slots (start_at, end_at);

-- ---------------------------------------------------------------------
-- Métricas diarias (opcional)
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS daily_metrics (
  date DATE PRIMARY KEY,
  total_appointments INTEGER DEFAULT 0,
  confirmed_appointments INTEGER DEFAULT 0,
  pending_appointments INTEGER DEFAULT 0,
  revenue_usd DECIMAL(10, 2) DEFAULT 0,
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- ---------------------------------------------------------------------
-- Publicaciones de redes sociales que el doctor sube desde /admin
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS posts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  image_path TEXT NOT NULL,      -- clave del objeto en Supabase Storage (bucket "posts")
  image_url TEXT NOT NULL,       -- URL pública servida al frontend
  caption VARCHAR(280),
  link_url TEXT,                 -- enlace a la publicación original (Instagram, Facebook, TikTok…)
  network VARCHAR(20),           -- instagram | facebook | tiktok | youtube
  is_active BOOLEAN DEFAULT true,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

ALTER TABLE posts ADD COLUMN IF NOT EXISTS link_url TEXT;
ALTER TABLE posts ADD COLUMN IF NOT EXISTS network VARCHAR(20);

CREATE INDEX IF NOT EXISTS idx_posts_active_created ON posts (is_active, created_at DESC);

-- Bucket público de Storage para las imágenes de los posts
INSERT INTO storage.buckets (id, name, public)
VALUES ('posts', 'posts', true)
ON CONFLICT (id) DO NOTHING;

-- ---------------------------------------------------------------------
-- updated_at automático
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS update_services_updated_at ON services;
CREATE TRIGGER update_services_updated_at
  BEFORE UPDATE ON services
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

DROP TRIGGER IF EXISTS update_appointments_updated_at ON appointments;
CREATE TRIGGER update_appointments_updated_at
  BEFORE UPDATE ON appointments
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

DROP TRIGGER IF EXISTS update_patients_updated_at ON patients;
CREATE TRIGGER update_patients_updated_at
  BEFORE UPDATE ON patients
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- ---------------------------------------------------------------------
-- Seguridad
-- La web entra solo desde el servidor con la service role key.
-- Con RLS activo y sin políticas, la clave pública (anon) NO puede leer
-- ni escribir pacientes, citas ni nada de lo anterior.
-- ---------------------------------------------------------------------
ALTER TABLE patients ENABLE ROW LEVEL SECURITY;
ALTER TABLE services ENABLE ROW LEVEL SECURITY;
ALTER TABLE appointments ENABLE ROW LEVEL SECURITY;
ALTER TABLE blocked_slots ENABLE ROW LEVEL SECURITY;
ALTER TABLE daily_metrics ENABLE ROW LEVEL SECURITY;
ALTER TABLE posts ENABLE ROW LEVEL SECURITY;

-- ---------------------------------------------------------------------
-- Servicios iniciales (solo si la tabla está vacía).
-- Los precios no se muestran en la reserva; ajústalos en Table Editor.
-- ---------------------------------------------------------------------
INSERT INTO services (name, description, duration_minutes, price_usd)
SELECT v.name, v.description, v.duration_minutes, v.price_usd
FROM (VALUES
  ('Consulta ginecológica', 'Valoración ginecológica completa', 30, 50.00),
  ('Control prenatal', 'Seguimiento del embarazo', 30, 75.00),
  ('Ecografía obstétrica o ginecológica', 'Ecografía del embarazo o ginecológica', 30, 60.00),
  ('Papanicolaou y colposcopía', 'Prevención del cáncer de cuello uterino', 30, 40.00),
  ('Valoración para parto o cesárea', 'Planificación del parto normal o de la cesárea humanizada', 30, 50.00)
) AS v(name, description, duration_minutes, price_usd)
WHERE NOT EXISTS (SELECT 1 FROM services);
