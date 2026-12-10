import { availabilityQuerySchema } from '@/lib/validation';
import { availableSlots } from '@/server/agenda';
import { json, parse, publicRoute } from '@/server/http';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

/** Turnos libres de un día para un servicio: GET /api/availability?date=2026-12-15&serviceId=… */
export const GET = publicRoute(
  async ({ request, repo }) => {
    const { searchParams } = request.nextUrl;
    const { date, serviceId } = parse(availabilityQuerySchema, {
      date: searchParams.get('date'),
      serviceId: searchParams.get('serviceId'),
    });
    const slots = await availableSlots(repo, date, serviceId);
    return json({ date, serviceId, slots, count: slots.length });
  },
  () => json({ error: 'Reserva en línea no disponible', slots: [] }, 503)
);
