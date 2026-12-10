'use client';

/**
 * Reserva en línea en un solo paso (motivo, día y hora, datos). La cita queda PENDIENTE
 * hasta que el consultorio la confirme por WhatsApp.
 * Se usa en la página /reservar y en la ventana que se abre desde cualquier botón "Reservar cita".
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  CalendarCheck,
  CalendarPlus,
  CheckCircle2,
  Clock,
  Loader2,
  MapPin,
  MessageCircle,
  PhoneCall,
} from 'lucide-react';
import { HOSPITAL, LINKS } from '../../constants/links';
import { BUSINESS_CONFIG } from '../../config/business';
import {
  capitalizeFirst,
  clinicDateOf,
  formatDateLong,
  formatMonthShort,
  formatTime,
  formatWeekdayShort,
  todayInClinic,
  upcomingOfficeDays,
} from '../../lib/schedule';
import { validateEcuadorianId } from '../../lib/validation';
import { normalizeEcPhone } from '../../lib/phone';
import { track } from '../../lib/track';

interface Service {
  id: string;
  name: string;
  description: string | null;
  duration_minutes: number;
}

interface Booked {
  startAt: string;
  serviceName: string;
  durationMinutes: number;
  name: string;
}

type FieldErrors = Partial<Record<'firstName' | 'lastName' | 'cedula' | 'phone' | 'consent', string>>;

const DOCTOR_WHATSAPP = '593992696599';

const inputClass =
  'w-full rounded-2xl border border-gray-200 bg-white px-4 py-3 text-base text-gray-900 shadow-sm transition focus:border-[#6A4C93] focus:outline-none focus:ring-4 focus:ring-[#6A4C93]/15';

function googleCalendarUrl(booked: Booked): string {
  const start = new Date(booked.startAt);
  const end = new Date(start.getTime() + booked.durationMinutes * 60000);
  const stamp = (d: Date) => d.toISOString().replace(/[-:]|\.\d{3}/g, '');
  const params = new URLSearchParams({
    action: 'TEMPLATE',
    text: `Cita con el Dr. Álex Criollo — ${booked.serviceName}`,
    dates: `${stamp(start)}/${stamp(end)}`,
    location: `${HOSPITAL.name}, ${HOSPITAL.office}, ${HOSPITAL.street}, ${HOSPITAL.city}`,
    details: 'Si no puedes asistir, avisa por WhatsApp al 099 269 6599.',
  });
  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}

function Fallback({ message }: { message: string }) {
  return (
    <div className="rounded-3xl bg-white p-8 text-center shadow-xl shadow-[#6A4C93]/5">
      <div className="mx-auto mb-5 flex h-14 w-14 items-center justify-center rounded-2xl bg-green-500 shadow-lg shadow-green-500/30">
        <MessageCircle className="h-7 w-7 text-white" />
      </div>
      <h2 className="font-display text-2xl font-semibold text-gray-900">Agenda por WhatsApp</h2>
      <p className="mx-auto mt-3 max-w-md text-gray-600">{message}</p>
      <div className="mt-6 flex flex-col justify-center gap-3 sm:flex-row">
        <a
          href={LINKS.whatsapp}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center justify-center gap-2 rounded-2xl bg-green-500 px-6 py-3 font-bold text-white shadow-lg shadow-green-500/30 transition hover:-translate-y-0.5"
        >
          <MessageCircle size={20} /> Escribir por WhatsApp
        </a>
        <a
          href={LINKS.phone}
          className="inline-flex items-center justify-center gap-2 rounded-2xl border-2 border-[#6A4C93] px-6 py-3 font-bold text-[#6A4C93] transition hover:bg-[#6A4C93] hover:text-white"
        >
          <PhoneCall size={20} /> Llamar
        </a>
      </div>
    </div>
  );
}

function StepTitle({ n, children }: { n: number; children: React.ReactNode }) {
  return (
    <h2 className="mb-4 flex items-center gap-3 font-display text-xl font-semibold text-gray-900">
      <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[#6A4C93] text-sm font-bold text-white">
        {n}
      </span>
      {children}
    </h2>
  );
}

export function BookingFlow({ variant = 'page', onClose }: { variant?: 'page' | 'modal'; onClose?: () => void }) {
  const top = useRef<HTMLDivElement>(null);
  const [services, setServices] = useState<Service[]>([]);
  const [servicesState, setServicesState] = useState<'loading' | 'ready' | 'unavailable'>('loading');
  const [serviceId, setServiceId] = useState('');

  const [days, setDays] = useState<string[]>([]);
  const [date, setDate] = useState('');
  const [slots, setSlots] = useState<string[]>([]);
  const [slotsState, setSlotsState] = useState<'idle' | 'loading' | 'ready' | 'error'>('idle');
  const [slot, setSlot] = useState('');

  const [form, setForm] = useState({ firstName: '', lastName: '', cedula: '', phone: '', notes: '', website: '' });
  const [consent, setConsent] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [submitError, setSubmitError] = useState('');
  const [sending, setSending] = useState(false);
  const [booked, setBooked] = useState<Booked | null>(null);

  // Días con consulta: se calculan en el navegador para que "hoy" sea el día real de la visita
  useEffect(() => {
    const upcoming = upcomingOfficeDays(todayInClinic(), BUSINESS_CONFIG.bookingDaysShown);
    setDays(upcoming);
    setDate((current) => current || upcoming[0] || '');
  }, []);

  useEffect(() => {
    fetch('/api/services')
      .then(async (res) => {
        if (!res.ok) throw new Error(String(res.status));
        const data = await res.json();
        if (!Array.isArray(data) || data.length === 0) throw new Error('sin servicios');
        setServices(data);
        setServiceId(data[0].id);
        setServicesState('ready');
      })
      .catch(() => setServicesState('unavailable'));
  }, []);

  const [slotsVersion, setSlotsVersion] = useState(0);

  useEffect(() => {
    if (!serviceId || !date) return;
    const controller = new AbortController();
    setSlotsState('loading');
    setSlot('');
    fetch(`/api/availability?date=${date}&serviceId=${serviceId}`, { signal: controller.signal })
      .then(async (res) => {
        if (!res.ok) throw new Error(String(res.status));
        const data = await res.json();
        setSlots(data.slots ?? []);
        setSlotsState('ready');
      })
      .catch((err) => {
        if (err?.name === 'AbortError') return;
        setSlots([]);
        setSlotsState('error');
      });
    return () => controller.abort();
  }, [serviceId, date, slotsVersion]);

  const selectedService = useMemo(() => services.find((s) => s.id === serviceId), [services, serviceId]);

  const updateField = (field: keyof typeof form, value: string) => {
    setForm((prev) => ({ ...prev, [field]: value }));
    setFieldErrors((prev) => ({ ...prev, [field]: undefined }));
  };

  const validate = (): FieldErrors => {
    const errors: FieldErrors = {};
    if (form.firstName.trim().length < 2) errors.firstName = 'Escribe tu nombre';
    if (form.lastName.trim().length < 2) errors.lastName = 'Escribe tu apellido';
    if (!validateEcuadorianId(form.cedula)) errors.cedula = 'Revisa tu número de cédula (10 dígitos)';
    if (!normalizeEcPhone(form.phone)) errors.phone = 'Escribe un celular válido, por ejemplo 0991234567';
    if (!consent) errors.consent = 'Necesitamos tu autorización para registrar la cita';
    return errors;
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError('');
    if (!selectedService || !slot) {
      setSubmitError('Elige el día y la hora de tu cita.');
      return;
    }
    const errors = validate();
    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) return;

    setSending(true);
    try {
      const res = await fetch('/api/reservas', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          serviceId: selectedService.id,
          startAt: slot,
          firstName: form.firstName.trim(),
          lastName: form.lastName.trim(),
          cedula: form.cedula.replace(/[\s-]/g, ''),
          phone: form.phone,
          notes: form.notes.trim() || undefined,
          consent,
          website: form.website,
        }),
      });
      const data = await res.json().catch(() => ({}));

      if (!res.ok) {
        if (data.slotTaken) setSlotsVersion((v) => v + 1);
        setSubmitError(data.error || 'No pudimos registrar la cita. Intenta de nuevo.');
        return;
      }

      track('reserva_enviada');
      setBooked({
        startAt: data.appointment.startAt,
        serviceName: data.appointment.serviceName,
        durationMinutes: data.appointment.durationMinutes,
        name: `${form.firstName.trim()} ${form.lastName.trim()}`,
      });
      if (variant === 'page') window.scrollTo({ top: 0, behavior: 'smooth' });
      else top.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    } catch {
      setSubmitError('Sin conexión. Revisa tu internet e intenta de nuevo.');
    } finally {
      setSending(false);
    }
  };

  const header =
    variant === 'page' ? (
      <header className="mb-8">
        <Link
          href="/"
          className="mb-6 inline-flex items-center gap-2 text-sm font-semibold text-[#6A4C93] hover:text-[#583C7E]"
        >
          <ArrowLeft size={16} /> Volver al inicio
        </Link>
        <span className="section-eyebrow text-[#2A9D8F]">Ginecología y obstetricia en Ambato</span>
        <h1 className="mt-3 font-display text-4xl font-semibold text-gray-900 text-balance md:text-5xl">
          Reserva tu cita
        </h1>
        <p className="mt-3 flex items-start gap-2 text-gray-600">
          <MapPin size={18} className="mt-0.5 flex-shrink-0 text-[#F48FB1]" />
          Dr. Álex Criollo · {HOSPITAL.name}, {HOSPITAL.office} · {HOSPITAL.street}
        </p>
      </header>
    ) : (
      <header className="mb-5 pr-10">
        <span className="section-eyebrow text-[#2A9D8F]">Reserva en línea</span>
        <h2 className="mt-2 font-display text-3xl font-semibold text-gray-900">Reserva tu cita</h2>
        <p className="mt-2 flex items-start gap-2 text-sm text-gray-600">
          <MapPin size={16} className="mt-0.5 flex-shrink-0 text-[#F48FB1]" />
          Dr. Álex Criollo · {HOSPITAL.name}, {HOSPITAL.office}
        </p>
      </header>
    );

  const shell = (children: React.ReactNode) =>
    variant === 'page' ? (
      <main className="relative min-h-screen overflow-hidden bg-gradient-to-br from-[--bg-primary] to-[#F3E5F5] py-10 md:py-16">
        <div className="absolute -right-24 -top-24 h-96 w-96 bg-[#F48FB1] blob-shape blur-3xl opacity-20" />
        <div className="absolute -bottom-24 -left-24 h-80 w-80 bg-[#2A9D8F] blob-shape blur-3xl opacity-10" />
        <div ref={top} className="relative z-10 mx-auto max-w-3xl px-4 sm:px-6">
          {header}
          {children}
        </div>
      </main>
    ) : (
      <div ref={top}>
        {header}
        {children}
      </div>
    );

  if (booked) {
    const when = `${formatDateLong(clinicDateOf(booked.startAt))} a las ${formatTime(booked.startAt)}`;
    const whatsappText = `Hola Dr. Criollo, acabo de reservar una cita por la página web para el ${when}, a nombre de ${booked.name}.`;
    return shell(
      <div className="rounded-3xl bg-white p-8 shadow-xl shadow-[#6A4C93]/5 md:p-10">
        <div className="mb-6 flex h-16 w-16 items-center justify-center rounded-2xl bg-[#2A9D8F] shadow-lg shadow-[#2A9D8F]/30">
          <CheckCircle2 className="h-8 w-8 text-white" />
        </div>
        <h2 className="font-display text-3xl font-semibold text-gray-900">¡Listo, tu cita quedó reservada!</h2>
        <p className="mt-3 text-gray-600">
          Tu cita está <strong>pendiente de confirmación</strong>. Envíanos el mensaje de WhatsApp para confirmarla
          (o te escribiremos nosotros). El pago se realiza en el consultorio.
        </p>

        <dl className="mt-8 space-y-3 rounded-2xl bg-[--bg-primary] p-6">
          <div className="flex justify-between gap-4">
            <dt className="text-gray-500">Fecha</dt>
            <dd className="text-right font-semibold text-gray-900">{capitalizeFirst(formatDateLong(clinicDateOf(booked.startAt)))}</dd>
          </div>
          <div className="flex justify-between gap-4">
            <dt className="text-gray-500">Hora</dt>
            <dd className="font-semibold text-gray-900">{formatTime(booked.startAt)}</dd>
          </div>
          <div className="flex justify-between gap-4">
            <dt className="text-gray-500">Motivo</dt>
            <dd className="text-right font-semibold text-gray-900">{booked.serviceName}</dd>
          </div>
          <div className="flex justify-between gap-4">
            <dt className="text-gray-500">Lugar</dt>
            <dd className="text-right font-semibold text-gray-900">
              {HOSPITAL.name}, {HOSPITAL.office}
            </dd>
          </div>
        </dl>

        <div className="mt-8 flex flex-col gap-3 sm:flex-row">
          <a
            href={`https://wa.me/${DOCTOR_WHATSAPP}?text=${encodeURIComponent(whatsappText)}`}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex flex-1 items-center justify-center gap-2 rounded-2xl bg-green-500 px-6 py-3.5 font-bold text-white shadow-lg shadow-green-500/30 transition hover:-translate-y-0.5"
          >
            <MessageCircle size={20} /> Confirmar por WhatsApp
          </a>
          <a
            href={googleCalendarUrl(booked)}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex flex-1 items-center justify-center gap-2 rounded-2xl border-2 border-[#6A4C93] px-6 py-3.5 font-bold text-[#6A4C93] transition hover:bg-[#6A4C93] hover:text-white"
          >
            <CalendarPlus size={20} /> Guardar en mi calendario
          </a>
        </div>
        <p className="mt-6 text-sm text-gray-500">
          ¿Necesitas cambiarla? Escríbenos por WhatsApp al 099 269 6599.
        </p>
        {onClose && (
          <button type="button" onClick={onClose} className="mt-4 text-sm font-semibold text-[#6A4C93] underline-offset-2 hover:underline">
            Cerrar
          </button>
        )}
      </div>
    );
  }

  if (servicesState === 'unavailable') {
    return shell(
      <Fallback message="La reserva en línea no está disponible en este momento. Escríbenos y te damos un turno enseguida." />
    );
  }

  if (servicesState === 'loading') {
    return shell(
      <div className="flex items-center justify-center gap-3 rounded-3xl bg-white p-12 text-gray-500 shadow-xl shadow-[#6A4C93]/5">
        <Loader2 className="h-5 w-5 animate-spin" /> Cargando horarios…
      </div>
    );
  }

  return shell(
    <form onSubmit={submit} noValidate className="space-y-6">
      {/* 1. Motivo */}
      <section className="rounded-3xl bg-white p-5 shadow-xl shadow-[#6A4C93]/5 md:p-7">
        <StepTitle n={1}>¿Qué necesitas?</StepTitle>
        <div className="flex flex-wrap gap-3">
          {services.map((service) => (
            <button
              key={service.id}
              type="button"
              onClick={() => setServiceId(service.id)}
              aria-pressed={service.id === serviceId}
              className={`rounded-2xl border-2 px-4 py-2.5 text-left text-sm font-semibold transition ${
                service.id === serviceId
                  ? 'border-[#6A4C93] bg-[#6A4C93] text-white shadow-lg shadow-[#6A4C93]/25'
                  : 'border-gray-200 bg-white text-gray-700 hover:border-[#6A4C93]/50'
              }`}
            >
              {service.name}
            </button>
          ))}
        </div>
      </section>

      {/* 2. Día y hora */}
      <section className="rounded-3xl bg-white p-5 shadow-xl shadow-[#6A4C93]/5 md:p-7">
        <StepTitle n={2}>Elige día y hora</StepTitle>

        <div className="-mx-2 flex gap-2 overflow-x-auto px-2 pb-2" role="listbox" aria-label="Días disponibles">
          {days.map((day) => (
            <button
              key={day}
              type="button"
              role="option"
              aria-selected={day === date}
              onClick={() => setDate(day)}
              className={`flex min-w-[68px] flex-shrink-0 flex-col items-center rounded-2xl border-2 px-3 py-2.5 transition ${
                day === date
                  ? 'border-[#2A9D8F] bg-[#2A9D8F] text-white shadow-lg shadow-[#2A9D8F]/25'
                  : 'border-gray-200 bg-white text-gray-700 hover:border-[#2A9D8F]/60'
              }`}
            >
              <span className="text-xs font-semibold uppercase">{formatWeekdayShort(day)}</span>
              <span className="text-2xl font-bold leading-tight">{Number(day.slice(8, 10))}</span>
              <span className="text-xs">{formatMonthShort(day)}</span>
            </button>
          ))}
        </div>

        <div className="mt-5">
          {slotsState === 'loading' && (
            <p className="flex items-center gap-2 text-sm text-gray-500">
              <Loader2 className="h-4 w-4 animate-spin" /> Buscando horarios libres…
            </p>
          )}
          {slotsState === 'error' && (
            <p className="text-sm text-red-600">
              No pudimos cargar los horarios.{' '}
              <button type="button" className="font-semibold underline" onClick={() => setSlotsVersion((v) => v + 1)}>
                Reintentar
              </button>
            </p>
          )}
          {slotsState === 'ready' && slots.length === 0 && (
            <p className="rounded-2xl bg-[--bg-primary] p-4 text-sm text-gray-600">
              No quedan horarios libres este día. Prueba con otro día o{' '}
              <a href={LINKS.whatsapp} target="_blank" rel="noopener noreferrer" className="font-semibold text-[#2A9D8F] underline">
                escríbenos por WhatsApp
              </a>
              .
            </p>
          )}
          {slotsState === 'ready' && slots.length > 0 && (
            <div className="grid grid-cols-3 gap-2 sm:grid-cols-5" role="listbox" aria-label="Horarios libres">
              {slots.map((s) => (
                <button
                  key={s}
                  type="button"
                  role="option"
                  aria-selected={s === slot}
                  onClick={() => {
                    setSlot(s);
                    setSubmitError('');
                  }}
                  className={`flex items-center justify-center gap-1.5 rounded-xl border-2 py-2.5 text-sm font-semibold transition ${
                    s === slot
                      ? 'border-[#6A4C93] bg-[#6A4C93] text-white'
                      : 'border-gray-200 text-gray-700 hover:border-[#6A4C93]/50'
                  }`}
                >
                  <Clock size={14} /> {formatTime(s)}
                </button>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* 3. Datos */}
      <section className="rounded-3xl bg-white p-5 shadow-xl shadow-[#6A4C93]/5 md:p-7">
        <StepTitle n={3}>Tus datos</StepTitle>
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="block">
            <span className="mb-1.5 block text-sm font-semibold text-gray-700">Nombres</span>
            <input
              className={inputClass}
              value={form.firstName}
              onChange={(e) => updateField('firstName', e.target.value)}
              autoComplete="given-name"
              maxLength={100}
              aria-invalid={Boolean(fieldErrors.firstName)}
            />
            {fieldErrors.firstName && <span className="mt-1 block text-sm text-red-600">{fieldErrors.firstName}</span>}
          </label>
          <label className="block">
            <span className="mb-1.5 block text-sm font-semibold text-gray-700">Apellidos</span>
            <input
              className={inputClass}
              value={form.lastName}
              onChange={(e) => updateField('lastName', e.target.value)}
              autoComplete="family-name"
              maxLength={100}
              aria-invalid={Boolean(fieldErrors.lastName)}
            />
            {fieldErrors.lastName && <span className="mt-1 block text-sm text-red-600">{fieldErrors.lastName}</span>}
          </label>
          <label className="block">
            <span className="mb-1.5 block text-sm font-semibold text-gray-700">Cédula</span>
            <input
              className={inputClass}
              value={form.cedula}
              onChange={(e) => updateField('cedula', e.target.value)}
              inputMode="numeric"
              maxLength={12}
              placeholder="10 dígitos"
              aria-invalid={Boolean(fieldErrors.cedula)}
            />
            {fieldErrors.cedula && <span className="mt-1 block text-sm text-red-600">{fieldErrors.cedula}</span>}
          </label>
          <label className="block">
            <span className="mb-1.5 block text-sm font-semibold text-gray-700">WhatsApp</span>
            <input
              className={inputClass}
              type="tel"
              value={form.phone}
              onChange={(e) => updateField('phone', e.target.value)}
              autoComplete="tel"
              placeholder="0991234567"
              aria-invalid={Boolean(fieldErrors.phone)}
            />
            {fieldErrors.phone && <span className="mt-1 block text-sm text-red-600">{fieldErrors.phone}</span>}
          </label>
          <label className="block sm:col-span-2">
            <span className="mb-1.5 block text-sm font-semibold text-gray-700">
              Comentario <span className="font-normal text-gray-400">(opcional)</span>
            </span>
            <textarea
              className={`${inputClass} min-h-[88px] resize-y`}
              value={form.notes}
              onChange={(e) => updateField('notes', e.target.value)}
              maxLength={500}
              placeholder="Ej.: control de embarazo de 20 semanas, primera consulta…"
            />
          </label>
          {/* Campo trampa para bots */}
          <input
            type="text"
            name="website"
            value={form.website}
            onChange={(e) => updateField('website', e.target.value)}
            tabIndex={-1}
            autoComplete="off"
            aria-hidden="true"
            className="absolute -left-[9999px] h-0 w-0 opacity-0"
          />
        </div>

        <label className="mt-5 flex cursor-pointer items-start gap-3 text-sm text-gray-600">
          <input
            type="checkbox"
            checked={consent}
            onChange={(e) => {
              setConsent(e.target.checked);
              setFieldErrors((prev) => ({ ...prev, consent: undefined }));
            }}
            className="mt-0.5 h-5 w-5 flex-shrink-0 rounded accent-[#6A4C93]"
          />
          <span>
            Autorizo el uso de mis datos solo para gestionar mi cita, según la{' '}
            <Link href="/privacidad" className="font-semibold text-[#6A4C93] underline">
              política de privacidad
            </Link>
            .
          </span>
        </label>
        {fieldErrors.consent && <p className="mt-1 text-sm text-red-600">{fieldErrors.consent}</p>}
      </section>

      {/* Resumen y envío */}
      <section className="rounded-3xl bg-[#6A4C93] p-6 text-white shadow-xl shadow-[#6A4C93]/25 md:p-8">
        <div className="flex items-start gap-3">
          <CalendarCheck className="mt-0.5 h-6 w-6 flex-shrink-0 text-[#F48FB1]" />
          <p className="text-lg">
            {slot ? (
              <>
                <span className="font-semibold">{selectedService?.name}</span> el{' '}
                <span className="font-semibold">{formatDateLong(date)}</span> a las{' '}
                <span className="font-semibold">{formatTime(slot)}</span>
              </>
            ) : (
              'Elige un horario para tu cita.'
            )}
          </p>
        </div>
        {submitError && (
          <p className="mt-4 rounded-2xl bg-white/15 p-3 text-sm font-medium" role="alert">
            {submitError}
          </p>
        )}
        <button
          type="submit"
          disabled={sending || !slot}
          className="mt-6 inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-white px-8 py-4 text-lg font-bold text-[#6A4C93] shadow-lg transition hover:-translate-y-0.5 disabled:cursor-not-allowed disabled:opacity-60 disabled:hover:translate-y-0"
        >
          {sending ? (
            <>
              <Loader2 className="h-5 w-5 animate-spin" /> Reservando…
            </>
          ) : (
            'Reservar cita'
          )}
        </button>
        <p className="mt-3 text-center text-sm text-[#E0D4FC]">Sin pago en línea: pagas en el consultorio.</p>
      </section>
    </form>
  );
}
