import { NextRequest, NextResponse } from 'next/server';
import { updateAppointmentStatusSchema } from '../../../../../lib/validation';
import { isSupabaseReady, supabaseAdmin } from '../../../../../lib/supabaseAdmin';
import { verifyAdminAuth } from '../../../../../lib/security';
import { logger } from '../../../../../lib/logger';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

/** Cambia el estado de una cita: pendiente, confirmada, atendida o cancelada. */
export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> | { id: string } }
) {
  if (!verifyAdminAuth(request)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  if (!isSupabaseReady()) {
    return NextResponse.json({ error: 'La base de datos no está configurada' }, { status: 503 });
  }

  const { id } = await Promise.resolve(params);
  const parsed = updateAppointmentStatusSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: 'Estado inválido' }, { status: 400 });
  }

  const { data, error } = await supabaseAdmin
    .from('appointments')
    .update({ status: parsed.data.status })
    .eq('id', id)
    .select('id, status')
    .maybeSingle();

  if (error) {
    logger.error({ error, appointmentId: id }, 'Error updating appointment status');
    // 23505: al reactivar una cita cancelada, ese horario ya lo tomó otra paciente
    const message =
      error.code === '23505'
        ? 'Ese horario ya está ocupado por otra cita'
        : 'No se pudo actualizar la cita';
    return NextResponse.json({ error: message }, { status: error.code === '23505' ? 409 : 500 });
  }
  if (!data) {
    return NextResponse.json({ error: 'Cita no encontrada' }, { status: 404 });
  }

  logger.info({ appointmentId: id, status: data.status }, 'Appointment status updated');
  return NextResponse.json({ appointment: data });
}
