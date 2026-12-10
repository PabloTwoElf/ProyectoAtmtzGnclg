import { json, publicRoute } from '@/server/http';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

/** Servicios que se ofrecen al reservar (sin precios). */
export const GET = publicRoute(
  async ({ repo }) => {
    const services = await repo.listServices();
    return json(
      services.map((s) => ({ id: s.id, name: s.name, description: s.description, duration_minutes: s.durationMinutes }))
    );
  },
  () => json({ error: 'Reserva en línea no disponible' }, 503)
);
