import { NextRequest, NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

import { adminDayQuerySchema } from '../../../../lib/validation';
import { isSupabaseReady, supabaseAdmin } from '../../../../lib/supabaseAdmin';
import { verifyAdminAuth } from '../../../../lib/security';
import { clinicDateOf, dayRange } from '../../../../lib/schedule';
import { logger } from '../../../../lib/logger';

interface PatientRow {
  first_name: string | null;
  last_name: string | null;
  cedula: string | null;
  phone: string | null;
  email: string | null;
}

/**
 * Agenda del panel: citas y bloqueos desde `date` durante `days` días (hora de Ambato).
 * GET /api/admin/day?date=2026-12-15&days=7
 */
export async function GET(request: NextRequest) {
  if (!verifyAdminAuth(request)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  if (!isSupabaseReady()) {
    return NextResponse.json({ error: 'La base de datos no está configurada' }, { status: 503 });
  }

  try {
    const { searchParams } = new URL(request.url);
    const result = adminDayQuerySchema.safeParse({
      date: searchParams.get('date'),
      days: searchParams.get('days') ?? undefined,
    });

    if (!result.success) {
      return NextResponse.json(
        { error: 'Invalid parameters', details: result.error.errors },
        { status: 400 }
      );
    }

    const { date, days } = result.data;
    const { from, to } = dayRange(date, days);

    const [appointmentsResult, blocksResult] = await Promise.all([
      supabaseAdmin
        .from('appointments')
        .select(
          'id, start_at, end_at, status, payment_method, transfer_reference, patient_notes, contact_name, contact_phone, services(name), patients(first_name, last_name, cedula, phone, email)'
        )
        .gte('start_at', from)
        .lt('start_at', to)
        .order('start_at', { ascending: true }),
      supabaseAdmin
        .from('blocked_slots')
        .select('id, start_at, end_at, reason')
        .lt('start_at', to)
        .gt('end_at', from)
        .order('start_at', { ascending: true }),
    ]);

    if (appointmentsResult.error) throw appointmentsResult.error;
    if (blocksResult.error) throw blocksResult.error;

    const appointments = (appointmentsResult.data ?? []).map((apt: any) => {
      const patient: PatientRow | null = Array.isArray(apt.patients) ? apt.patients[0] : apt.patients;
      const service = Array.isArray(apt.services) ? apt.services[0] : apt.services;
      const patientName = [patient?.first_name, patient?.last_name].filter(Boolean).join(' ');
      return {
        id: apt.id,
        clinicDate: clinicDateOf(apt.start_at),
        startAt: apt.start_at,
        endAt: apt.end_at,
        status: apt.status,
        paymentMethod: apt.payment_method,
        transferReference: apt.transfer_reference,
        notes: apt.patient_notes,
        serviceName: service?.name ?? null,
        patientName: apt.contact_name || patientName || 'Sin nombre',
        patientPhone: apt.contact_phone || patient?.phone || null,
        patientCedula: patient?.cedula ?? null,
        patientEmail: patient?.email ?? null,
      };
    });

    const count = (status: string) => appointments.filter((a) => a.status === status).length;

    return NextResponse.json({
      date,
      days,
      stats: {
        total: appointments.length,
        pending: count('PENDING'),
        confirmed: count('CONFIRMED'),
        completed: count('COMPLETED'),
        awaitingTransfer: count('AWAITING_TRANSFER'),
        cancelled: count('CANCELLED'),
      },
      appointments,
      blocks: (blocksResult.data ?? []).map((block) => ({
        id: block.id,
        startAt: block.start_at,
        endAt: block.end_at,
        reason: block.reason,
      })),
    });
  } catch (error) {
    logger.error({ error }, 'Error in admin day endpoint');
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
