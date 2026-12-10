'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Images,
  Loader2,
  Lock,
  LogOut,
  MessageCircle,
  Phone,
  Trash2,
} from 'lucide-react';
import { HOSPITAL } from '../../constants/links';
import {
  addDays,
  blocksForDate,
  capitalizeFirst,
  clinicDateOf,
  dayRange,
  formatDateLong,
  formatMonthShort,
  formatTime,
  formatWeekdayShort,
  todayInClinic,
} from '../../lib/schedule';
import { toWhatsAppNumber } from '../../lib/phone';
import { NETWORK_LABEL, type SocialNetwork } from '../../lib/social';

interface AgendaAppointment {
  id: string;
  clinicDate: string;
  startAt: string;
  endAt: string;
  status: string;
  paymentMethod: string;
  transferReference: string | null;
  notes: string | null;
  serviceName: string | null;
  patientName: string;
  patientPhone: string | null;
  patientCedula: string | null;
}

interface Block {
  id: string;
  startAt: string;
  endAt: string;
  reason: string | null;
}

interface Post {
  id: string;
  image_url: string;
  caption: string | null;
  link_url?: string | null;
  network?: SocialNetwork | null;
  created_at: string;
}

const KEY_STORAGE = 'admin-key';
const ACTIVE = ['PENDING', 'CONFIRMED', 'AWAITING_TRANSFER'];

const STATUS: Record<string, { label: string; className: string }> = {
  PENDING: { label: 'Por confirmar', className: 'bg-amber-100 text-amber-800' },
  CONFIRMED: { label: 'Confirmada', className: 'bg-green-100 text-green-800' },
  COMPLETED: { label: 'Atendida', className: 'bg-teal-100 text-teal-800' },
  CANCELLED: { label: 'Cancelada', className: 'bg-red-100 text-red-700' },
  AWAITING_TRANSFER: { label: 'Transferencia por aprobar', className: 'bg-orange-100 text-orange-800' },
  EXPIRED: { label: 'Expirada', className: 'bg-gray-100 text-gray-600' },
};

const card = 'rounded-3xl bg-white p-5 shadow-lg shadow-[#6A4C93]/5 md:p-6';
const inputClass =
  'w-full rounded-xl border border-gray-200 px-3 py-2.5 text-base focus:border-[#6A4C93] focus:outline-none focus:ring-4 focus:ring-[#6A4C93]/15';

function whatsappMessage(apt: AgendaAppointment): string {
  const firstName = apt.patientName.split(' ')[0];
  const when = `${formatDateLong(apt.clinicDate)} a las ${formatTime(apt.startAt)}`;
  const place = `${HOSPITAL.name}, ${HOSPITAL.office} (${HOSPITAL.street}, ${HOSPITAL.city})`;
  if (apt.status === 'CONFIRMED') {
    return `Hola ${firstName}, le recordamos su cita con el Dr. Álex Criollo el ${when} en ${place}. Si no puede asistir, por favor avísenos por este medio. ¡Gracias!`;
  }
  return `Hola ${firstName}, le saluda el consultorio del Dr. Álex Criollo. Confirmamos su cita${
    apt.serviceName ? ` de ${apt.serviceName.toLowerCase()}` : ''
  } el ${when} en ${place}. Por favor responda este mensaje para confirmar su asistencia.`;
}

function blockLabel(block: Block, date: string): string {
  const { from, to } = dayRange(date);
  const coversDay = Date.parse(block.startAt) <= Date.parse(from) && Date.parse(block.endAt) >= Date.parse(to);
  return coversDay ? 'Todo el día' : `${formatTime(block.startAt)} – ${formatTime(block.endAt)}`;
}

export default function AdminPage() {
  const [apiKey, setApiKey] = useState('');
  const [keyInput, setKeyInput] = useState('');
  const [loginError, setLoginError] = useState('');
  const [loggingIn, setLoggingIn] = useState(false);
  const [tab, setTab] = useState<'agenda' | 'posts'>('agenda');

  const logout = useCallback(() => {
    try {
      sessionStorage.removeItem(KEY_STORAGE);
    } catch {
      // sin almacenamiento
    }
    setApiKey('');
  }, []);

  const call = useCallback(
    async (path: string, init: RequestInit = {}) => {
      const res = await fetch(path, {
        ...init,
        headers: { ...(init.headers as Record<string, string>), Authorization: `Bearer ${apiKey}` },
      });
      if (res.status === 401) {
        logout();
        throw new Error('La sesión expiró. Vuelve a ingresar.');
      }
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Algo salió mal. Intenta de nuevo.');
      return data;
    },
    [apiKey, logout]
  );

  // Recordar la sesión mientras la pestaña esté abierta
  useEffect(() => {
    try {
      const saved = sessionStorage.getItem(KEY_STORAGE);
      if (saved) setApiKey(saved);
    } catch {
      // sin almacenamiento
    }
  }, []);

  const login = async (e: React.FormEvent) => {
    e.preventDefault();
    const key = keyInput.trim();
    if (!key) return;
    setLoggingIn(true);
    setLoginError('');
    try {
      const res = await fetch(`/api/admin/day?date=${todayInClinic()}&days=1`, {
        headers: { Authorization: `Bearer ${key}` },
      });
      if (res.status === 401) throw new Error('Contraseña incorrecta.');
      if (res.status === 503) throw new Error('La base de datos todavía no está configurada en Vercel (Supabase).');
      if (!res.ok) throw new Error('No se pudo conectar. Revisa que la base de datos esté creada.');
      try {
        sessionStorage.setItem(KEY_STORAGE, key);
      } catch {
        // sin almacenamiento
      }
      setApiKey(key);
      setKeyInput('');
    } catch (err: any) {
      setLoginError(err.message);
    } finally {
      setLoggingIn(false);
    }
  };

  if (!apiKey) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-gradient-to-br from-[--bg-primary] to-[#F3E5F5] px-4">
        <form onSubmit={login} className="w-full max-w-sm rounded-3xl bg-white p-8 shadow-xl shadow-[#6A4C93]/10">
          <div className="mb-6 flex h-12 w-12 items-center justify-center rounded-2xl bg-[#6A4C93]">
            <Lock className="h-6 w-6 text-white" />
          </div>
          <h1 className="font-display text-2xl font-semibold text-gray-900">Panel del consultorio</h1>
          <p className="mt-1 text-sm text-gray-500">Agenda de citas y publicaciones de la web.</p>
          <label className="mt-6 block">
            <span className="mb-1.5 block text-sm font-semibold text-gray-700">Contraseña</span>
            <input
              type="password"
              value={keyInput}
              onChange={(e) => setKeyInput(e.target.value)}
              className={inputClass}
              autoComplete="current-password"
              autoFocus
            />
          </label>
          {loginError && <p className="mt-3 text-sm text-red-600">{loginError}</p>}
          <button
            type="submit"
            disabled={loggingIn || !keyInput.trim()}
            className="mt-6 inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-[#6A4C93] py-3 font-semibold text-white transition hover:bg-[#583C7E] disabled:opacity-50"
          >
            {loggingIn && <Loader2 className="h-4 w-4 animate-spin" />} Entrar
          </button>
        </form>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-[--bg-primary] pb-16">
      <header className="sticky top-0 z-20 border-b border-gray-100 bg-white/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-3 px-4 py-3">
          <span className="font-display text-lg font-semibold text-[#6A4C93]">Dr. Álex Criollo · Panel</span>
          <button onClick={logout} className="inline-flex items-center gap-1.5 text-sm text-gray-500 hover:text-gray-800">
            <LogOut size={16} /> Salir
          </button>
        </div>
        <nav className="mx-auto flex max-w-5xl gap-2 px-4 pb-3">
          {[
            { id: 'agenda' as const, label: 'Agenda', icon: CalendarDays },
            { id: 'posts' as const, label: 'Publicaciones', icon: Images },
          ].map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              onClick={() => setTab(id)}
              className={`inline-flex items-center gap-2 rounded-full px-4 py-2 text-sm font-semibold transition ${
                tab === id ? 'bg-[#6A4C93] text-white shadow-md shadow-[#6A4C93]/25' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
              }`}
            >
              <Icon size={16} /> {label}
            </button>
          ))}
        </nav>
      </header>

      <div className="mx-auto max-w-5xl px-4 pt-6">
        {tab === 'agenda' ? <Agenda call={call} /> : <Posts call={call} />}
      </div>
    </main>
  );
}

type Call = (path: string, init?: RequestInit) => Promise<any>;

// ---------------------------------------------------------------------------
// Agenda
// ---------------------------------------------------------------------------

function Agenda({ call }: { call: Call }) {
  const [weekStart, setWeekStart] = useState(todayInClinic());
  const [selected, setSelected] = useState(todayInClinic());
  const [appointments, setAppointments] = useState<AgendaAppointment[]>([]);
  const [blocks, setBlocks] = useState<Block[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busyId, setBusyId] = useState('');
  const [reload, setReload] = useState(0);

  const [blockMode, setBlockMode] = useState<'day' | 'hours'>('day');
  const [blockStart, setBlockStart] = useState('08:00');
  const [blockEnd, setBlockEnd] = useState('11:00');
  const [blockReason, setBlockReason] = useState('');
  const [blockSaving, setBlockSaving] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError('');
    call(`/api/admin/day?date=${weekStart}&days=7`)
      .then((data) => {
        if (cancelled) return;
        setAppointments(data.appointments ?? []);
        setBlocks(data.blocks ?? []);
      })
      .catch((err) => !cancelled && setError(err.message))
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [call, weekStart, reload]);

  const week = useMemo(() => Array.from({ length: 7 }, (_, i) => addDays(weekStart, i)), [weekStart]);
  const dayAppointments = appointments.filter((a) => a.clinicDate === selected);
  const dayBlocks = blocks.filter((b) => {
    const { from, to } = dayRange(selected);
    return Date.parse(b.startAt) < Date.parse(to) && Date.parse(b.endAt) > Date.parse(from);
  });
  const officeBlocks = blocksForDate(selected);

  const goToWeek = (start: string) => {
    setWeekStart(start);
    setSelected(start);
  };

  const setStatus = async (apt: AgendaAppointment, status: string) => {
    if (status === 'CANCELLED' && !window.confirm(`¿Cancelar la cita de ${apt.patientName}?`)) return;
    setBusyId(apt.id);
    try {
      await call(`/api/admin/appointments/${apt.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status }),
      });
      setAppointments((prev) => prev.map((a) => (a.id === apt.id ? { ...a, status } : a)));
    } catch (err: any) {
      setError(err.message);
    } finally {
      setBusyId('');
    }
  };

  const approveTransfer = async (apt: AgendaAppointment) => {
    setBusyId(apt.id);
    try {
      await call('/api/admin/approve-transfer', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ appointmentId: apt.id, approvedBy: 'Dr. Álex Criollo' }),
      });
      setReload((n) => n + 1);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setBusyId('');
    }
  };

  const createBlock = async (e: React.FormEvent) => {
    e.preventDefault();
    setBlockSaving(true);
    setError('');
    try {
      await call('/api/admin/blocks', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          date: selected,
          ...(blockMode === 'hours' ? { start: blockStart, end: blockEnd } : {}),
          reason: blockReason.trim() || undefined,
        }),
      });
      setBlockReason('');
      setReload((n) => n + 1);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setBlockSaving(false);
    }
  };

  const removeBlock = async (block: Block) => {
    setBusyId(block.id);
    try {
      await call(`/api/admin/blocks/${block.id}`, { method: 'DELETE' });
      setBlocks((prev) => prev.filter((b) => b.id !== block.id));
    } catch (err: any) {
      setError(err.message);
    } finally {
      setBusyId('');
    }
  };

  return (
    <div className="space-y-5">
      {/* Semana */}
      <section className={card}>
        <div className="mb-4 flex items-center justify-between gap-2">
          <button
            onClick={() => goToWeek(addDays(weekStart, -7))}
            className="rounded-full p-2 text-gray-500 hover:bg-gray-100"
            aria-label="Semana anterior"
          >
            <ChevronLeft size={20} />
          </button>
          <div className="flex items-center gap-2">
            <button
              onClick={() => goToWeek(todayInClinic())}
              className="rounded-full bg-[#2A9D8F]/10 px-4 py-1.5 text-sm font-semibold text-[#2A9D8F] hover:bg-[#2A9D8F]/20"
            >
              Hoy
            </button>
            <input
              type="date"
              value={selected}
              onChange={(e) => e.target.value && goToWeek(e.target.value)}
              className="rounded-full border border-gray-200 px-3 py-1.5 text-sm"
              aria-label="Ir a una fecha"
            />
          </div>
          <button
            onClick={() => goToWeek(addDays(weekStart, 7))}
            className="rounded-full p-2 text-gray-500 hover:bg-gray-100"
            aria-label="Semana siguiente"
          >
            <ChevronRight size={20} />
          </button>
        </div>

        <div className="grid grid-cols-7 gap-1.5">
          {week.map((day) => {
            const active = appointments.filter((a) => a.clinicDate === day && ACTIVE.includes(a.status)).length;
            const hasOffice = blocksForDate(day).length > 0;
            const isSelected = day === selected;
            return (
              <button
                key={day}
                onClick={() => setSelected(day)}
                className={`relative flex flex-col items-center rounded-2xl py-2 transition ${
                  isSelected
                    ? 'bg-[#6A4C93] text-white shadow-md shadow-[#6A4C93]/30'
                    : hasOffice
                    ? 'bg-gray-50 text-gray-800 hover:bg-gray-100'
                    : 'text-gray-300'
                }`}
              >
                <span className="text-[11px] font-semibold uppercase">{formatWeekdayShort(day)}</span>
                <span className="text-xl font-bold leading-tight">{Number(day.slice(8, 10))}</span>
                <span className="text-[11px]">{formatMonthShort(day)}</span>
                {active > 0 && (
                  <span
                    className={`mt-1 rounded-full px-2 text-xs font-bold ${
                      isSelected ? 'bg-white text-[#6A4C93]' : 'bg-[#F48FB1] text-white'
                    }`}
                  >
                    {active}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </section>

      {error && (
        <p className="rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-700" role="alert">
          {error}
        </p>
      )}

      {/* Citas del día */}
      <section className={card}>
        <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="font-display text-xl font-semibold text-gray-900">{capitalizeFirst(formatDateLong(selected))}</h2>
          <span className="text-sm text-gray-500">
            {officeBlocks.length > 0
              ? `Consulta: ${officeBlocks.map((b) => `${b.start}–${b.end}`).join(' y ')}`
              : 'Sin horario de consulta'}
          </span>
        </div>

        {loading ? (
          <p className="flex items-center gap-2 text-sm text-gray-500">
            <Loader2 className="h-4 w-4 animate-spin" /> Cargando…
          </p>
        ) : dayAppointments.length === 0 ? (
          <p className="text-sm text-gray-500">No hay citas este día.</p>
        ) : (
          <ul className="space-y-3">
            {dayAppointments.map((apt) => {
              const status = STATUS[apt.status] ?? { label: apt.status, className: 'bg-gray-100 text-gray-600' };
              const busy = busyId === apt.id;
              const closed = apt.status === 'CANCELLED' || apt.status === 'COMPLETED' || apt.status === 'EXPIRED';
              return (
                <li key={apt.id} className={`rounded-2xl border border-gray-100 p-4 ${closed ? 'opacity-60' : ''}`}>
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <p className="text-lg font-bold text-gray-900">
                        {formatTime(apt.startAt)}{' '}
                        <span className="text-sm font-normal text-gray-400">– {formatTime(apt.endAt)}</span>
                      </p>
                      <p className="font-semibold text-gray-900">{apt.patientName}</p>
                      <p className="text-sm text-gray-500">
                        {apt.serviceName ?? 'Consulta'}
                        {apt.patientCedula && ` · CI ${apt.patientCedula}`}
                      </p>
                    </div>
                    <span className={`rounded-full px-3 py-1 text-xs font-semibold ${status.className}`}>{status.label}</span>
                  </div>

                  {apt.notes && <p className="mt-2 rounded-xl bg-[--bg-primary] p-3 text-sm text-gray-700">{apt.notes}</p>}
                  {apt.transferReference && (
                    <p className="mt-2 text-xs text-gray-500">Ref. transferencia: {apt.transferReference}</p>
                  )}

                  <div className="mt-3 flex flex-wrap gap-2">
                    {apt.patientPhone && (
                      <>
                        <a
                          href={`https://wa.me/${toWhatsAppNumber(apt.patientPhone)}?text=${encodeURIComponent(whatsappMessage(apt))}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 rounded-full bg-green-500 px-3.5 py-2 text-sm font-semibold text-white hover:bg-green-600"
                        >
                          <MessageCircle size={16} /> {apt.status === 'CONFIRMED' ? 'Recordar' : 'WhatsApp'}
                        </a>
                        <a
                          href={`tel:${apt.patientPhone}`}
                          className="inline-flex items-center gap-1.5 rounded-full border border-gray-200 px-3.5 py-2 text-sm font-semibold text-gray-700 hover:bg-gray-50"
                        >
                          <Phone size={16} /> Llamar
                        </a>
                      </>
                    )}
                    {apt.status === 'PENDING' && (
                      <button
                        disabled={busy}
                        onClick={() => setStatus(apt, 'CONFIRMED')}
                        className="rounded-full bg-[#6A4C93] px-3.5 py-2 text-sm font-semibold text-white hover:bg-[#583C7E] disabled:opacity-50"
                      >
                        Confirmar
                      </button>
                    )}
                    {apt.status === 'AWAITING_TRANSFER' && (
                      <button
                        disabled={busy}
                        onClick={() => approveTransfer(apt)}
                        className="rounded-full bg-[#6A4C93] px-3.5 py-2 text-sm font-semibold text-white hover:bg-[#583C7E] disabled:opacity-50"
                      >
                        Aprobar transferencia
                      </button>
                    )}
                    {(apt.status === 'PENDING' || apt.status === 'CONFIRMED') && (
                      <button
                        disabled={busy}
                        onClick={() => setStatus(apt, 'COMPLETED')}
                        className="rounded-full border border-[#2A9D8F] px-3.5 py-2 text-sm font-semibold text-[#2A9D8F] hover:bg-[#2A9D8F]/10 disabled:opacity-50"
                      >
                        Atendida
                      </button>
                    )}
                    {!closed && (
                      <button
                        disabled={busy}
                        onClick={() => setStatus(apt, 'CANCELLED')}
                        className="rounded-full px-3.5 py-2 text-sm font-semibold text-red-600 hover:bg-red-50 disabled:opacity-50"
                      >
                        Cancelar
                      </button>
                    )}
                    {closed && apt.status !== 'EXPIRED' && (
                      <button
                        disabled={busy}
                        onClick={() => setStatus(apt, 'PENDING')}
                        className="rounded-full px-3.5 py-2 text-sm font-semibold text-gray-500 hover:bg-gray-100 disabled:opacity-50"
                      >
                        Reabrir
                      </button>
                    )}
                    {busy && <Loader2 className="h-5 w-5 animate-spin self-center text-gray-400" />}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {/* Bloqueos */}
      <section className={card}>
        <h2 className="font-display text-xl font-semibold text-gray-900">Bloquear horario</h2>
        <p className="mt-1 text-sm text-gray-500">
          Las pacientes no podrán reservar en el horario bloqueado. Las citas que ya existen no se tocan.
        </p>

        {dayBlocks.length > 0 && (
          <ul className="mt-4 space-y-2">
            {dayBlocks.map((block) => (
              <li key={block.id} className="flex items-center justify-between gap-3 rounded-2xl bg-gray-50 px-4 py-3">
                <span className="text-sm">
                  <span className="font-semibold text-gray-900">{blockLabel(block, selected)}</span>
                  {clinicDateOf(block.startAt) !== clinicDateOf(new Date(Date.parse(block.endAt) - 1).toISOString()) &&
                    ' (varios días)'}
                  {block.reason && <span className="text-gray-500"> · {block.reason}</span>}
                </span>
                <button
                  onClick={() => removeBlock(block)}
                  disabled={busyId === block.id}
                  className="inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-sm font-semibold text-red-600 hover:bg-red-50 disabled:opacity-50"
                >
                  <Trash2 size={14} /> Quitar
                </button>
              </li>
            ))}
          </ul>
        )}

        <form onSubmit={createBlock} className="mt-4 space-y-3">
          <div className="flex flex-wrap gap-2">
            {[
              { id: 'day' as const, label: 'Todo el día' },
              { id: 'hours' as const, label: 'Solo unas horas' },
            ].map((option) => (
              <button
                key={option.id}
                type="button"
                onClick={() => setBlockMode(option.id)}
                className={`rounded-full px-4 py-2 text-sm font-semibold transition ${
                  blockMode === option.id ? 'bg-[#2A9D8F] text-white' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                }`}
              >
                {option.label}
              </button>
            ))}
          </div>
          {blockMode === 'hours' && (
            <div className="flex items-center gap-2">
              <input type="time" value={blockStart} step={1800} onChange={(e) => setBlockStart(e.target.value)} className={inputClass} />
              <span className="text-gray-400">a</span>
              <input type="time" value={blockEnd} step={1800} onChange={(e) => setBlockEnd(e.target.value)} className={inputClass} />
            </div>
          )}
          <input
            value={blockReason}
            onChange={(e) => setBlockReason(e.target.value)}
            placeholder="Motivo (opcional): cirugía, congreso, vacaciones…"
            maxLength={200}
            className={inputClass}
          />
          <button
            type="submit"
            disabled={blockSaving}
            className="inline-flex items-center gap-2 rounded-2xl bg-gray-900 px-5 py-2.5 text-sm font-semibold text-white hover:bg-gray-700 disabled:opacity-50"
          >
            {blockSaving && <Loader2 className="h-4 w-4 animate-spin" />}
            Bloquear {formatDateLong(selected)}
          </button>
        </form>
      </section>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Publicaciones
// ---------------------------------------------------------------------------

function Posts({ call }: { call: Call }) {
  const [posts, setPosts] = useState<Post[]>([]);
  const [loading, setLoading] = useState(true);
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState('');
  const [link, setLink] = useState('');
  const [caption, setCaption] = useState('');
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  const load = useCallback(() => {
    setLoading(true);
    fetch('/api/posts')
      .then((res) => res.json())
      .then((data) => setPosts(data.posts ?? []))
      .catch(() => setPosts([]))
      .finally(() => setLoading(false));
  }, []);

  useEffect(load, [load]);

  useEffect(() => {
    if (!file) {
      setPreview('');
      return;
    }
    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  const upload = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setMessage('');
    if (!file) {
      setError('Elige la imagen de la publicación.');
      return;
    }
    setUploading(true);
    try {
      const formData = new FormData();
      formData.append('file', file);
      if (link.trim()) formData.append('link', link.trim());
      if (caption.trim()) formData.append('caption', caption.trim());
      await call('/api/posts', { method: 'POST', body: formData });
      setFile(null);
      setLink('');
      setCaption('');
      const input = document.getElementById('post-file-input') as HTMLInputElement | null;
      if (input) input.value = '';
      setMessage('¡Publicado! Ya aparece en la página principal.');
      load();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setUploading(false);
    }
  };

  const remove = async (post: Post) => {
    if (!window.confirm('¿Quitar esta publicación de la página?')) return;
    try {
      await call(`/api/posts/${post.id}`, { method: 'DELETE' });
      setPosts((prev) => prev.filter((p) => p.id !== post.id));
    } catch (err: any) {
      setError(err.message);
    }
  };

  return (
    <div className="space-y-5">
      <form onSubmit={upload} className={card}>
        <h2 className="font-display text-xl font-semibold text-gray-900">Nueva publicación</h2>
        <ol className="mt-2 list-decimal space-y-1 pl-5 text-sm text-gray-500">
          <li>En Instagram o Facebook abre tu publicación, toca «Compartir» o «···» y elige «Copiar enlace».</li>
          <li>Pégalo abajo y elige la misma imagen desde la galería.</li>
          <li>Toca «Publicar»: aparece en la web y al tocarla abre tu publicación original.</li>
        </ol>

        <div className="mt-5 grid gap-4 md:grid-cols-[1fr_180px]">
          <div className="space-y-4">
            <label className="block">
              <span className="mb-1.5 block text-sm font-semibold text-gray-700">Enlace de la publicación</span>
              <input
                type="url"
                inputMode="url"
                value={link}
                onChange={(e) => setLink(e.target.value)}
                placeholder="https://www.instagram.com/p/…"
                className={inputClass}
              />
            </label>
            <label className="block">
              <span className="mb-1.5 block text-sm font-semibold text-gray-700">Imagen (JPG, PNG o WEBP, hasta 8 MB)</span>
              <input
                id="post-file-input"
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={(e) => setFile(e.target.files?.[0] ?? null)}
                className="w-full rounded-xl border border-gray-200 px-3 py-2 text-sm"
              />
            </label>
            <label className="block">
              <span className="mb-1.5 block text-sm font-semibold text-gray-700">
                Texto corto <span className="font-normal text-gray-400">(opcional)</span>
              </span>
              <input
                value={caption}
                onChange={(e) => setCaption(e.target.value)}
                maxLength={280}
                placeholder="Ej.: Parto humanizado: tu pareja puede acompañarte"
                className={inputClass}
              />
            </label>
          </div>
          <div className="flex aspect-square items-center justify-center overflow-hidden rounded-2xl bg-gray-50 text-xs text-gray-400">
            {preview ? <img src={preview} alt="Vista previa" className="h-full w-full object-cover" /> : 'Vista previa'}
          </div>
        </div>

        {error && <p className="mt-4 text-sm text-red-600">{error}</p>}
        {message && <p className="mt-4 text-sm font-semibold text-[#2A9D8F]">{message}</p>}

        <button
          type="submit"
          disabled={uploading}
          className="mt-5 inline-flex items-center gap-2 rounded-2xl bg-[#6A4C93] px-6 py-3 font-semibold text-white hover:bg-[#583C7E] disabled:opacity-50"
        >
          {uploading && <Loader2 className="h-4 w-4 animate-spin" />} Publicar
        </button>
      </form>

      <section className={card}>
        <h2 className="mb-4 font-display text-xl font-semibold text-gray-900">En la página ahora</h2>
        {loading ? (
          <p className="flex items-center gap-2 text-sm text-gray-500">
            <Loader2 className="h-4 w-4 animate-spin" /> Cargando…
          </p>
        ) : posts.length === 0 ? (
          <p className="text-sm text-gray-500">Todavía no hay publicaciones.</p>
        ) : (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
            {posts.map((post) => (
              <div key={post.id} className="overflow-hidden rounded-2xl border border-gray-100">
                <img src={post.image_url} alt={post.caption || 'Publicación'} className="aspect-square w-full object-cover" />
                <div className="space-y-1 p-2">
                  {post.caption && <p className="truncate text-xs text-gray-600">{post.caption}</p>}
                  <div className="flex items-center justify-between gap-2">
                    {post.link_url ? (
                      <a
                        href={post.link_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-xs font-semibold text-[#6A4C93]"
                      >
                        {post.network ? NETWORK_LABEL[post.network] : 'Ver'} <ExternalLink size={12} />
                      </a>
                    ) : (
                      <span className="text-xs text-gray-400">Sin enlace</span>
                    )}
                    <button
                      onClick={() => remove(post)}
                      className="rounded-full p-1.5 text-red-500 hover:bg-red-50"
                      aria-label="Quitar publicación"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
