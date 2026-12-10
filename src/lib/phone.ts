/**
 * Celulares de Ecuador. Acepta "0991234567", "099 123 4567", "+593991234567" o "593991234567"
 * y devuelve siempre "+593991234567". Devuelve null si no es un celular válido.
 */
export function normalizeEcPhone(raw: string): string | null {
  const compact = raw.replace(/[\s\-().]/g, '');
  const match = compact.match(/^(?:\+?593|0)?(9\d{8})$/);
  return match ? `+593${match[1]}` : null;
}

/** Número para enlaces wa.me (sin "+"). Si el formato no es reconocible, deja solo los dígitos. */
export function toWhatsAppNumber(raw: string): string {
  const normalized = normalizeEcPhone(raw);
  return (normalized ?? raw).replace(/\D/g, '');
}
