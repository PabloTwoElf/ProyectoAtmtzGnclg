import { createBlockSchema } from '@/lib/validation';
import { clinicIso, dayRange, minutesOf } from '@/lib/schedule';
import { json, parseJson, staffRoute } from '@/server/http';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

/** Bloquea un horario (cirugía, congreso, vacaciones). Sin horas = día completo. */
export const POST = staffRoute(async ({ request, repo }) => {
  const { date, start, end, reason } = await parseJson(request, createBlockSchema);
  const range =
    start && end ? { from: clinicIso(date, minutesOf(start)), to: clinicIso(date, minutesOf(end)) } : dayRange(date);
  const block = await repo.createBlock({ startAt: range.from, endAt: range.to, reason: reason || null });
  return json({ block }, 201);
});
