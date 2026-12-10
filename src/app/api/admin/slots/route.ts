import { availabilityQuerySchema } from '@/lib/validation';
import { availableSlots } from '@/server/agenda';
import { parse, staffRoute } from '@/server/http';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

/** Turnos libres para agendar desde el panel (sin anticipación mínima). */
export const GET = staffRoute(async ({ request, repo }) => {
  const { searchParams } = request.nextUrl;
  const { date, serviceId } = parse(availabilityQuerySchema, {
    date: searchParams.get('date'),
    serviceId: searchParams.get('serviceId'),
  });
  return { slots: await availableSlots(repo, date, serviceId, true) };
});
