/**
 * Reglas de la reserva en línea.
 * El horario de atención NO va aquí: sale de OFFICE_HOURS en src/constants/links.js.
 * Para cerrar un día puntual (vacaciones, congreso) lo más fácil es bloquearlo desde /admin.
 */
export const BUSINESS_CONFIG = {
  // Cada cuántos minutos empieza un turno
  slotDuration: 30,

  // Tiempo mínimo de anticipación para reservar (en horas)
  minimumAdvanceBooking: 2,

  // Tiempo máximo de anticipación para reservar (en días)
  maximumAdvanceBooking: 60,

  // Cuántos días con consulta se muestran en la página de reserva
  bookingDaysShown: 15,

  // Días cerrados puntuales (YYYY-MM-DD)
  closedDates: [] as string[],

  // Días cerrados todos los años (MM-DD)
  recurringClosedDates: ['01-01', '12-25'] as string[],

  // Tiempo de expiración para citas pendientes de pago en línea (en minutos)
  pendingExpirationMinutes: 30,

  // Zona horaria
  timezone: 'America/Guayaquil',
};
