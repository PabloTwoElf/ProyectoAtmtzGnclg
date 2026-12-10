import { NextRequest, NextResponse } from 'next/server';
import { quickBookingSchema } from '../../../lib/validation';
import { normalizeEcPhone } from '../../../lib/phone';
import { isSupabaseReady, supabaseAdmin } from '../../../lib/supabaseAdmin';
import { ACTIVE_STATUSES, isSlotBookable } from '../../../lib/slots';
import { logger } from '../../../lib/logger';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

/** Máximo de citas futuras activas por cédula (frena reservas basura sin revelar datos de nadie). */
const MAX_ACTIVE_PER_PATIENT = 2;

const UNAVAILABLE =
  'La reserva en línea no está disponible en este momento. Escríbenos por WhatsApp y te agendamos.';

function fail(status: number, error: string, extra: Record<string, unknown> = {}) {
  return NextResponse.json({ error, ...extra }, { status });
}

/**
 * Reserva rápida: crea (o reutiliza por cédula) la paciente y la cita en estado PENDING.
 * El pago se hace en el consultorio; el doctor confirma desde /admin.
 */
export async function POST(request: NextRequest) {
  if (!isSupabaseReady()) return fail(503, UNAVAILABLE);

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return fail(400, 'Solicitud inválida');
  }

  const parsed = quickBookingSchema.safeParse(body);
  if (!parsed.success) {
    return fail(400, 'Revisa los datos del formulario.', {
      fields: parsed.error.flatten().fieldErrors,
    });
  }

  const input = parsed.data;
  const cedula = input.cedula.replace(/[\s-]/g, '');
  const phone = normalizeEcPhone(input.phone) as string;
  const contactName = `${input.firstName} ${input.lastName}`.replace(/\s+/g, ' ').trim();

  try {
    const { data: service, error: serviceError } = await supabaseAdmin
      .from('services')
      .select('id, name, duration_minutes')
      .eq('id', input.serviceId)
      .eq('is_active', true)
      .maybeSingle();

    if (serviceError) throw serviceError;
    if (!service) return fail(404, 'Ese servicio ya no está disponible. Elige otro, por favor.');

    if (!(await isSlotBookable(input.startAt, service.id))) {
      return fail(409, 'Ese horario acaba de ocuparse. Elige otro, por favor.', { slotTaken: true });
    }

    // La paciente se reutiliza por cédula. Sus datos guardados no se sobrescriben desde la web:
    // el nombre y el WhatsApp de esta reserva quedan en la propia cita.
    const { data: existing, error: findError } = await supabaseAdmin
      .from('patients')
      .select('id')
      .eq('cedula', cedula)
      .maybeSingle();
    if (findError) throw findError;

    let patientId: string | undefined = existing?.id;

    if (patientId) {
      const { count, error: countError } = await supabaseAdmin
        .from('appointments')
        .select('id', { count: 'exact', head: true })
        .eq('patient_id', patientId)
        .in('status', ACTIVE_STATUSES)
        .gt('start_at', new Date().toISOString());
      if (countError) throw countError;

      if ((count ?? 0) >= MAX_ACTIVE_PER_PATIENT) {
        return fail(409, 'No pudimos registrar la cita con estos datos. Escríbenos por WhatsApp y te ayudamos.');
      }
    } else {
      const { data: created, error: createError } = await supabaseAdmin
        .from('patients')
        .insert({
          cedula,
          first_name: input.firstName,
          last_name: input.lastName,
          phone,
        })
        .select('id')
        .single();

      if (createError?.code === '23505') {
        // Otra reserva con la misma cédula se registró a la vez
        const { data: retry } = await supabaseAdmin.from('patients').select('id').eq('cedula', cedula).maybeSingle();
        patientId = retry?.id;
      } else if (createError) {
        throw createError;
      } else {
        patientId = created.id;
      }
    }

    if (!patientId) throw new Error('No se pudo obtener la paciente');

    const start = new Date(input.startAt);
    const end = new Date(start.getTime() + service.duration_minutes * 60000);

    const { data: appointment, error: appointmentError } = await supabaseAdmin
      .from('appointments')
      .insert({
        service_id: service.id,
        patient_id: patientId,
        patient_notes: input.notes || null,
        contact_name: contactName,
        contact_phone: phone,
        start_at: start.toISOString(),
        end_at: end.toISOString(),
        status: 'PENDING',
        payment_method: 'EN_CONSULTORIO',
      })
      .select('id, start_at')
      .single();

    if (appointmentError?.code === '23505') {
      return fail(409, 'Ese horario acaba de ocuparse. Elige otro, por favor.', { slotTaken: true });
    }
    if (appointmentError) throw appointmentError;

    logger.info({ appointmentId: appointment.id }, 'Web booking created');

    return NextResponse.json(
      {
        appointment: {
          id: appointment.id,
          startAt: appointment.start_at,
          serviceName: service.name,
          durationMinutes: service.duration_minutes,
        },
      },
      { status: 201 }
    );
  } catch (error) {
    // Sin datos personales en el log
    logger.error({ error }, 'Error in POST /api/reservas');
    return fail(500, 'No pudimos registrar la cita. Intenta de nuevo o escríbenos por WhatsApp.');
  }
}
