import { quickBookingSchema } from '@/lib/validation';
import { createWebBooking } from '@/server/agenda';
import { alCambiarCita } from '@/server/integraciones';
import { clientIp, json, parseJson, publicRoute, rateLimit } from '@/server/http';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const UNAVAILABLE =
  'La reserva en línea no está disponible en este momento. Escríbenos por WhatsApp y te agendamos.';

/**
 * Reserva rápida: crea (o reutiliza por cédula) la paciente y la cita en estado PENDIENTE.
 * El pago se hace en el consultorio; el doctor confirma desde el panel.
 */
export const POST = publicRoute(
  async ({ request, repo }) => {
    if (!rateLimit(`reserva:${clientIp(request)}`, 8, 60 * 60 * 1000)) {
      return json({ error: 'Demasiados intentos. Escríbenos por WhatsApp y te ayudamos.' }, 429);
    }
    const input = await parseJson(request, quickBookingSchema);
    const { appointment, service } = await createWebBooking(repo, input);
    // A Google Calendar del doctor y aviso al instante a los dispositivos del equipo
    await alCambiarCita(repo, appointment, { avisar: true });
    return json(
      {
        appointment: {
          id: appointment.id,
          startAt: appointment.startAt,
          serviceName: service.name,
          durationMinutes: service.durationMinutes,
        },
      },
      201
    );
  },
  () => json({ error: UNAVAILABLE }, 503)
);
