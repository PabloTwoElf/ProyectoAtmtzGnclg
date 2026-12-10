import { NextRequest, NextResponse } from 'next/server';
import { isSupabaseReady, supabaseAdmin } from '../../../../../lib/supabaseAdmin';
import { verifyAdminAuth } from '../../../../../lib/security';
import { logger } from '../../../../../lib/logger';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

/** Quita un bloqueo de horario. */
export async function DELETE(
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
  const { error } = await supabaseAdmin.from('blocked_slots').delete().eq('id', id);

  if (error) {
    logger.error({ error, blockId: id }, 'Error deleting blocked slot');
    return NextResponse.json({ error: 'No se pudo quitar el bloqueo' }, { status: 500 });
  }
  return NextResponse.json({ success: true });
}
