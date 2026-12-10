import { NextRequest, NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

import { availabilityQuerySchema } from '../../../lib/validation';
import { getAvailableSlots } from '../../../lib/slots';
import { isSupabaseReady } from '../../../lib/supabaseAdmin';
import { logger } from '../../../lib/logger';

export async function GET(request: NextRequest) {
  if (!isSupabaseReady()) {
    return NextResponse.json({ error: 'Reserva en línea no disponible', slots: [] }, { status: 503 });
  }

  try {
    const { searchParams } = new URL(request.url);

    const result = availabilityQuerySchema.safeParse({
      date: searchParams.get('date'),
      serviceId: searchParams.get('serviceId'),
    });

    if (!result.success) {
      return NextResponse.json(
        { error: 'Invalid parameters', details: result.error.errors },
        { status: 400 }
      );
    }

    const { date, serviceId } = result.data;
    const availableSlots = await getAvailableSlots(date, serviceId);

    return NextResponse.json(
      {
        date,
        serviceId,
        slots: availableSlots,
        count: availableSlots.length,
      },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (error) {
    logger.error({ error }, 'Error in availability endpoint');
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}
