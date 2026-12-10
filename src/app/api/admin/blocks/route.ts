import { NextRequest, NextResponse } from 'next/server';
import { createBlockSchema } from '../../../../lib/validation';
import { isSupabaseReady, supabaseAdmin } from '../../../../lib/supabaseAdmin';
import { verifyAdminAuth } from '../../../../lib/security';
import { clinicIso, dayRange, minutesOf } from '../../../../lib/schedule';
import { logger } from '../../../../lib/logger';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

/**
 * Bloquea un horario para que nadie pueda reservarlo.
 * Sin `start`/`end` se bloquea el día completo.
 */
export async function POST(request: NextRequest) {
  if (!verifyAdminAuth(request)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  if (!isSupabaseReady()) {
    return NextResponse.json({ error: 'La base de datos no está configurada' }, { status: 503 });
  }

  const parsed = createBlockSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    const message = parsed.error.errors[0]?.message ?? 'Datos inválidos';
    return NextResponse.json({ error: message }, { status: 400 });
  }

  const { date, start, end, reason } = parsed.data;
  const range =
    start && end
      ? { from: clinicIso(date, minutesOf(start)), to: clinicIso(date, minutesOf(end)) }
      : dayRange(date);

  const { data, error } = await supabaseAdmin
    .from('blocked_slots')
    .insert({ start_at: range.from, end_at: range.to, reason: reason || null })
    .select('id, start_at, end_at, reason')
    .single();

  if (error) {
    logger.error({ error }, 'Error creating blocked slot');
    return NextResponse.json({ error: 'No se pudo bloquear el horario' }, { status: 500 });
  }

  return NextResponse.json(
    { block: { id: data.id, startAt: data.start_at, endAt: data.end_at, reason: data.reason } },
    { status: 201 }
  );
}
