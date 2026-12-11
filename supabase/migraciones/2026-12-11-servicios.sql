-- =====================================================================
-- Servicios que se ofrecen (2026-12-11). Ya aplicado en producción. Se puede ejecutar varias veces.
--   Control prenatal de embarazo normal y alto riesgo · Consulta ginecológica · Papanicolaou y colposcopía ·
--   Cirugía ginecológica · Valoración para parto y cesárea
-- La ecografía deja de ofrecerse: se desactiva (no se borra) para que las citas y cobros antiguos la sigan mostrando.
-- =====================================================================

UPDATE services SET name = 'Control prenatal de embarazo normal y alto riesgo',
  description = 'Seguimiento del embarazo normal y del embarazo de alto riesgo'
WHERE name = 'Control prenatal';

UPDATE services SET name = 'Valoración para parto y cesárea' WHERE name = 'Valoración para parto o cesárea';

UPDATE services SET is_active = false WHERE name = 'Ecografía obstétrica o ginecológica';

INSERT INTO services (name, description, duration_minutes, price_usd)
SELECT 'Cirugía ginecológica', 'Valoración y planificación de la cirugía ginecológica', 30, 50.00
WHERE NOT EXISTS (SELECT 1 FROM services WHERE name = 'Cirugía ginecológica');

SELECT name, duration_minutes, price_usd, is_active FROM services ORDER BY is_active DESC, name;
