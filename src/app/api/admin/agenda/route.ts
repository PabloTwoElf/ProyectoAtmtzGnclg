import { agendaQuerySchema } from '@/lib/medical/schemas';
import { dayRange } from '@/lib/schedule';
import { parse, staffRoute } from '@/server/http';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

/** Citas y bloqueos desde `from` durante `days` días (hora de Ambato). */
export const GET = staffRoute(async ({ request, repo }) => {
  const { searchParams } = request.nextUrl;
  const { from, days } = parse(agendaQuerySchema, {
    from: searchParams.get('from'),
    days: searchParams.get('days') ?? undefined,
  });
  const range = dayRange(from, days);
  const [appointments, blocks] = await Promise.all([repo.listAgenda(range), repo.listBlocks(range)]);
  return { from, days, appointments, blocks };
});
