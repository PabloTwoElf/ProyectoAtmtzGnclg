'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { CalendarPlus, ChevronLeft, ChevronRight, Lock, Trash2 } from 'lucide-react';
import { api, useApi } from '@/components/admin/api';
import { STATUS_BLOCK, STATUS_TONE } from '@/components/admin/appointment-ui';
import { AppointmentModal } from '@/components/admin/agenda/AppointmentModal';
import { BlockModal } from '@/components/admin/agenda/BlockModal';
import { NewAppointmentModal, type NewAppointmentDefaults } from '@/components/admin/agenda/NewAppointmentModal';
import { Badge, Button, Checkbox, Modal, Notice, PageHeader, cx, useToast } from '@/components/admin/ui';
import {
  addDays,
  blocksForDate,
  capitalizeFirst,
  clinicDateOf,
  formatDateLong,
  formatTime,
  formatWeekdayShort,
  minutesOf,
  todayInClinic,
  weekdayOf,
} from '@/lib/schedule';
import { STATUS_LABEL, type AgendaItem, type Block } from '@/lib/medical/types';

type View = 'day' | 'week' | 'month';

const START_HOUR = 7;
const END_HOUR = 21;
const HOUR_PX = 52;
const GRID_HEIGHT = (END_HOUR - START_HOUR) * HOUR_PX;

const VIEWS: Array<{ id: View; label: string }> = [
  { id: 'day', label: 'Día' },
  { id: 'week', label: 'Semana' },
  { id: 'month', label: 'Mes' },
];

const LEGEND = ['PENDING', 'CONFIRMED', 'COMPLETED', 'CANCELLED'] as const;

const mondayOf = (date: string) => addDays(date, -((weekdayOf(date) + 6) % 7));
const firstOfMonth = (date: string) => `${date.slice(0, 8)}01`;
const minutesInClinic = (iso: string) => minutesOf(formatTime(iso));
const toY = (minutes: number) => ((minutes - START_HOUR * 60) / 60) * HOUR_PX;

function monthLabel(date: string) {
  return capitalizeFirst(
    new Date(`${date}T12:00:00-05:00`).toLocaleDateString('es-EC', { month: 'long', year: 'numeric', timeZone: 'America/Guayaquil' })
  );
}

function rangeFor(view: View, anchor: string): { from: string; days: number } {
  if (view === 'day') return { from: anchor, days: 1 };
  if (view === 'week') return { from: mondayOf(anchor), days: 7 };
  return { from: mondayOf(firstOfMonth(anchor)), days: 42 };
}

/** Columnas para citas que se cruzan en el mismo día (sobrecupos). */
function layoutDay(items: AgendaItem[]) {
  const sorted = [...items].sort((a, b) => a.startAt.localeCompare(b.startAt));
  const placed: Array<{ item: AgendaItem; col: number; cols: number }> = [];
  let cluster: typeof placed = [];
  let clusterEnd = 0;
  const flush = () => {
    const cols = Math.max(1, ...cluster.map((p) => p.col + 1));
    cluster.forEach((p) => (p.cols = cols));
    placed.push(...cluster);
    cluster = [];
  };
  for (const item of sorted) {
    const start = Date.parse(item.startAt);
    if (cluster.length && start >= clusterEnd) flush();
    const used = new Set(cluster.filter((p) => Date.parse(p.item.endAt) > start).map((p) => p.col));
    let col = 0;
    while (used.has(col)) col++;
    cluster.push({ item, col, cols: 1 });
    clusterEnd = Math.max(clusterEnd, Date.parse(item.endAt));
  }
  flush();
  return placed;
}

function blockSpan(block: Block, date: string): { start: number; end: number } | null {
  const startDate = clinicDateOf(block.startAt);
  const endDate = clinicDateOf(new Date(Date.parse(block.endAt) - 1).toISOString());
  if (date < startDate || date > endDate) return null;
  const start = date === startDate ? minutesInClinic(block.startAt) : 0;
  const end = date === endDate ? minutesInClinic(block.endAt) || 24 * 60 : 24 * 60;
  return { start, end: end <= start ? 24 * 60 : end };
}

function nowMinutes() {
  return minutesInClinic(new Date().toISOString());
}

export default function AgendaPage() {
  const toast = useToast();
  const today = todayInClinic();
  const [view, setView] = useState<View>('week');
  const [anchor, setAnchor] = useState(today);
  const [showCancelled, setShowCancelled] = useState(false);
  const [selected, setSelected] = useState<AgendaItem | null>(null);
  const [selectedBlock, setSelectedBlock] = useState<Block | null>(null);
  const [newDefaults, setNewDefaults] = useState<NewAppointmentDefaults | null>(null);
  const [blockDate, setBlockDate] = useState<string | null>(null);
  const [now, setNow] = useState<number | null>(null);

  // En el celular empieza en la vista de día; ?nueva=1 abre "Nueva cita"
  useEffect(() => {
    if (window.innerWidth < 768) setView('day');
    const params = new URLSearchParams(window.location.search);
    if (params.get('nueva') === '1') setNewDefaults({});
    const date = params.get('fecha');
    if (date && /^\d{4}-\d{2}-\d{2}$/.test(date)) {
      setAnchor(date);
      setView('day');
    }
    setNow(nowMinutes());
    const timer = setInterval(() => setNow(nowMinutes()), 60000);
    return () => clearInterval(timer);
  }, []);

  const range = rangeFor(view, anchor);
  const { data, error, loading, reload } = useApi<{ appointments: AgendaItem[]; blocks: Block[] }>(
    `/api/admin/agenda?from=${range.from}&days=${range.days}`
  );

  const appointments = useMemo(
    () => (data?.appointments ?? []).filter((a) => showCancelled || (a.status !== 'CANCELLED' && a.status !== 'EXPIRED')),
    [data, showCancelled]
  );
  const blocks = data?.blocks ?? [];
  const byDate = useMemo(() => {
    const map = new Map<string, AgendaItem[]>();
    for (const a of appointments) map.set(a.clinicDate, [...(map.get(a.clinicDate) ?? []), a]);
    return map;
  }, [appointments]);

  const move = (direction: -1 | 1) => {
    if (view === 'day') setAnchor(addDays(anchor, direction));
    else if (view === 'week') setAnchor(addDays(anchor, 7 * direction));
    else {
      const [y, m] = anchor.split('-').map(Number);
      const next = new Date(Date.UTC(y, m - 1 + direction, 1));
      setAnchor(next.toISOString().slice(0, 10));
    }
  };

  const title =
    view === 'day'
      ? capitalizeFirst(formatDateLong(anchor))
      : view === 'week'
        ? `Semana del ${formatDateLong(range.from).split(', ')[1]} al ${formatDateLong(addDays(range.from, 6)).split(', ')[1]}`
        : monthLabel(anchor);

  const openNew = useCallback((date?: string, time?: string) => setNewDefaults({ date, time }), []);

  const onChanged = (updated: AgendaItem) => {
    setSelected(updated);
    reload();
  };

  async function removeBlock(block: Block) {
    try {
      await api(`/api/admin/blocks/${block.id}`, { method: 'DELETE' });
      toast('Bloqueo eliminado');
      setSelectedBlock(null);
      reload();
    } catch (err) {
      toast((err as Error).message, 'error');
    }
  }

  const days = view === 'day' ? [anchor] : Array.from({ length: 7 }, (_, i) => addDays(range.from, i));

  return (
    <>
      <PageHeader
        title="Agenda"
        subtitle="Citas de la web y del consultorio. Toca un espacio libre para agendar."
        actions={
          <>
            <Button variant="outline" icon={Lock} onClick={() => setBlockDate(view === 'month' ? today : anchor)}>
              Bloquear horario
            </Button>
            <Button icon={CalendarPlus} onClick={() => openNew(anchor >= today ? anchor : today)}>
              Nueva cita
            </Button>
          </>
        }
      />

      {/* Barra de navegación del calendario */}
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <div className="inline-flex rounded-xl bg-slate-100 p-1 dark:bg-slate-800">
          {VIEWS.map((v) => (
            <button
              key={v.id}
              type="button"
              onClick={() => setView(v.id)}
              className={cx(
                'rounded-lg px-3.5 py-1.5 text-sm font-semibold transition',
                view === v.id ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-950 dark:text-white' : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
              )}
              aria-pressed={view === v.id}
            >
              {v.label}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-1">
          <Button variant="outline" size="icon" onClick={() => move(-1)} aria-label="Anterior">
            <ChevronLeft className="h-4 w-4" />
          </Button>
          <Button variant="outline" size="sm" className="h-9" onClick={() => setAnchor(today)}>
            Hoy
          </Button>
          <Button variant="outline" size="icon" onClick={() => move(1)} aria-label="Siguiente">
            <ChevronRight className="h-4 w-4" />
          </Button>
        </div>
        <h2 className="min-w-0 flex-1 truncate text-base font-semibold text-slate-800 dark:text-slate-100 sm:text-lg">{title}</h2>
        <Checkbox label="Ver canceladas" checked={showCancelled} onChange={setShowCancelled} />
      </div>

      <div className="mb-3 flex flex-wrap gap-2">
        {LEGEND.map((s) => (
          <Badge key={s} tone={STATUS_TONE[s]}>
            {STATUS_LABEL[s]}
          </Badge>
        ))}
        <Badge tone="gray" icon={Lock}>
          Bloqueado
        </Badge>
      </div>

      {error && <Notice tone="error" className="mb-3">{error}</Notice>}

      <div className={cx('transition-opacity', loading && data ? 'opacity-60' : '')}>
        {view === 'month' ? (
          <MonthGrid
            anchor={anchor}
            from={range.from}
            today={today}
            byDate={byDate}
            blocks={blocks}
            onDay={(date) => {
              setAnchor(date);
              setView('day');
            }}
          />
        ) : (
          <TimeGrid
            days={days}
            today={today}
            now={now}
            byDate={byDate}
            blocks={blocks}
            onSelect={setSelected}
            onSelectBlock={setSelectedBlock}
            onEmpty={(date, time) => openNew(date, time)}
            onDayTitle={
              view === 'week'
                ? (date) => {
                    setAnchor(date);
                    setView('day');
                  }
                : undefined
            }
          />
        )}
      </div>

      <AppointmentModal appointment={selected} onClose={() => setSelected(null)} onChanged={onChanged} />

      <NewAppointmentModal
        open={newDefaults !== null}
        defaults={newDefaults ?? undefined}
        onClose={() => setNewDefaults(null)}
        onCreated={(appointment) => {
          setNewDefaults(null);
          setAnchor(appointment.clinicDate);
          reload();
          setSelected(appointment);
        }}
      />

      <BlockModal
        open={blockDate !== null}
        defaultDate={blockDate ?? undefined}
        onClose={() => setBlockDate(null)}
        onCreated={() => {
          setBlockDate(null);
          reload();
        }}
      />

      <Modal
        open={selectedBlock !== null}
        onClose={() => setSelectedBlock(null)}
        title="Horario bloqueado"
        size="sm"
        footer={
          <>
            <Button variant="ghost" onClick={() => setSelectedBlock(null)}>
              Cerrar
            </Button>
            <Button variant="danger" icon={Trash2} onClick={() => selectedBlock && removeBlock(selectedBlock)}>
              Quitar bloqueo
            </Button>
          </>
        }
      >
        {selectedBlock && (
          <div className="space-y-1 text-sm text-slate-600 dark:text-slate-300">
            <p className="font-medium text-slate-900 dark:text-white">{selectedBlock.reason || 'Sin motivo'}</p>
            <p>
              Desde {capitalizeFirst(formatDateLong(clinicDateOf(selectedBlock.startAt)))}, {formatTime(selectedBlock.startAt)}
            </p>
            <p>
              Hasta {capitalizeFirst(formatDateLong(clinicDateOf(selectedBlock.endAt)))}, {formatTime(selectedBlock.endAt)}
            </p>
          </div>
        )}
      </Modal>
    </>
  );
}

// ---------------------------------------------------------------------------
// Vista de día y de semana
// ---------------------------------------------------------------------------

function TimeGrid({
  days,
  today,
  now,
  byDate,
  blocks,
  onSelect,
  onSelectBlock,
  onEmpty,
  onDayTitle,
}: {
  days: string[];
  today: string;
  now: number | null;
  byDate: Map<string, AgendaItem[]>;
  blocks: Block[];
  onSelect: (a: AgendaItem) => void;
  onSelectBlock: (b: Block) => void;
  onEmpty: (date: string, time: string) => void;
  onDayTitle?: (date: string) => void;
}) {
  const hours = Array.from({ length: END_HOUR - START_HOUR }, (_, i) => START_HOUR + i);
  const multi = days.length > 1;

  return (
    <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white dark:border-slate-800 dark:bg-slate-900">
      <div className="overflow-x-auto">
        <div className={cx(multi && 'min-w-[760px]')}>
          {/* Encabezado de días */}
          <div className="sticky top-0 z-10 flex border-b border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
            <div className="w-14 shrink-0" />
            {days.map((date) => {
              const isToday = date === today;
              const count = (byDate.get(date) ?? []).filter((a) => a.status !== 'CANCELLED').length;
              const content = (
                <>
                  <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                    {formatWeekdayShort(date)}
                  </span>
                  <span
                    className={cx(
                      'flex h-8 w-8 items-center justify-center rounded-full text-base font-semibold',
                      isToday ? 'bg-brand-600 text-white dark:bg-brand-500' : 'text-slate-800 dark:text-slate-100'
                    )}
                  >
                    {Number(date.slice(8))}
                  </span>
                  <span className="text-[11px] text-slate-400">{count ? `${count} ${count === 1 ? 'cita' : 'citas'}` : '—'}</span>
                </>
              );
              const cellClass = 'flex min-w-0 flex-1 flex-col items-center gap-0.5 border-l border-slate-100 py-2 dark:border-slate-800';
              return onDayTitle ? (
                <button
                  key={date}
                  type="button"
                  onClick={() => onDayTitle(date)}
                  className={cx(cellClass, 'hover:bg-slate-50 dark:hover:bg-slate-800/60')}
                  title="Ver el día"
                >
                  {content}
                </button>
              ) : (
                <div key={date} className={cellClass}>
                  {content}
                </div>
              );
            })}
          </div>

          {/* Cuadrícula */}
          <div className="relative flex">
            <div className="relative w-14 shrink-0" style={{ height: GRID_HEIGHT }}>
              {hours.map((h) => (
                <span key={h} className="absolute right-2 -translate-y-1/2 text-[11px] tabular-nums text-slate-400" style={{ top: (h - START_HOUR) * HOUR_PX }}>
                  {h > START_HOUR ? `${String(h).padStart(2, '0')}:00` : ''}
                </span>
              ))}
            </div>

            {days.map((date) => {
              const office = blocksForDate(date);
              const dayBlocks = blocks.map((b) => ({ block: b, span: blockSpan(b, date) })).filter((x) => x.span);
              const placed = layoutDay(byDate.get(date) ?? []);
              return (
                <div
                  key={date}
                  className="relative min-w-0 flex-1 cursor-pointer border-l border-slate-100 bg-slate-50/70 dark:border-slate-800 dark:bg-slate-950/40"
                  style={{ height: GRID_HEIGHT }}
                  onClick={(event) => {
                    const rect = event.currentTarget.getBoundingClientRect();
                    const minutes = START_HOUR * 60 + Math.floor(((event.clientY - rect.top) / HOUR_PX) * 2) * 30;
                    if (date < today) return;
                    onEmpty(date, `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`);
                  }}
                  title={date >= today ? 'Toca para agendar' : undefined}
                >
                  {/* Horario de atención (fondo claro) */}
                  {office.map((o, i) => (
                    <div
                      key={i}
                      className="pointer-events-none absolute inset-x-0 bg-white dark:bg-slate-900"
                      style={{ top: toY(minutesOf(o.start)), height: toY(minutesOf(o.end)) - toY(minutesOf(o.start)) }}
                      aria-hidden
                    />
                  ))}
                  {/* Líneas de hora */}
                  {hours.map((h) => (
                    <div key={h} className="pointer-events-none absolute inset-x-0 border-t border-slate-100 dark:border-slate-800" style={{ top: (h - START_HOUR) * HOUR_PX }} aria-hidden />
                  ))}

                  {/* Bloqueos */}
                  {dayBlocks.map(({ block, span }) => {
                    const top = Math.max(0, toY(span!.start));
                    const bottom = Math.min(GRID_HEIGHT, toY(span!.end));
                    if (bottom <= 0 || top >= GRID_HEIGHT) return null;
                    return (
                      <button
                        key={block.id}
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onSelectBlock(block);
                        }}
                        className="absolute inset-x-0.5 z-[1] overflow-hidden rounded-md border border-slate-300 px-1.5 py-1 text-left text-[11px] font-semibold text-slate-600 dark:border-slate-600 dark:text-slate-300"
                        style={{
                          top,
                          height: bottom - top,
                          backgroundImage:
                            'repeating-linear-gradient(135deg, rgba(148,163,184,.22) 0 6px, transparent 6px 12px)',
                        }}
                      >
                        <Lock className="mr-1 inline h-3 w-3" aria-hidden />
                        {block.reason || 'Bloqueado'}
                      </button>
                    );
                  })}

                  {/* Citas */}
                  {placed.map(({ item, col, cols }) => {
                    const start = minutesInClinic(item.startAt);
                    const end = Math.max(minutesInClinic(item.endAt), start + 20);
                    const top = toY(start);
                    const height = Math.max(toY(end) - top - 2, 22);
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onSelect(item);
                        }}
                        className={cx(
                          'absolute z-[2] overflow-hidden rounded-md border-l-[3px] px-1.5 py-0.5 text-left text-xs shadow-sm transition',
                          STATUS_BLOCK[item.status]
                        )}
                        style={{ top: top + 1, height, left: `calc(${(col / cols) * 100}% + 2px)`, width: `calc(${100 / cols}% - 4px)` }}
                        title={`${formatTime(item.startAt)} · ${item.patientName} · ${STATUS_LABEL[item.status]}`}
                      >
                        <span className="block truncate font-semibold">{item.patientName}</span>
                        {height > 34 && (
                          <span className="block truncate opacity-75">
                            {formatTime(item.startAt)} · {item.serviceName ?? 'Consulta'}
                          </span>
                        )}
                      </button>
                    );
                  })}

                  {/* Hora actual */}
                  {date === today && now !== null && now >= START_HOUR * 60 && now <= END_HOUR * 60 && (
                    <div className="pointer-events-none absolute inset-x-0 z-[3] flex items-center" style={{ top: toY(now) }} aria-hidden>
                      <span className="-ml-1 h-2 w-2 rounded-full bg-red-500" />
                      <span className="h-px flex-1 bg-red-500" />
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Vista de mes
// ---------------------------------------------------------------------------

function MonthGrid({
  anchor,
  from,
  today,
  byDate,
  blocks,
  onDay,
}: {
  anchor: string;
  from: string;
  today: string;
  byDate: Map<string, AgendaItem[]>;
  blocks: Block[];
  onDay: (date: string) => void;
}) {
  const month = anchor.slice(0, 7);
  const cells = Array.from({ length: 42 }, (_, i) => addDays(from, i));
  const weekdays = Array.from({ length: 7 }, (_, i) => formatWeekdayShort(addDays(from, i)));

  return (
    <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white dark:border-slate-800 dark:bg-slate-900">
      <div className="grid grid-cols-7 border-b border-slate-200 dark:border-slate-800">
        {weekdays.map((w) => (
          <div key={w} className="py-2 text-center text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
            {w}
          </div>
        ))}
      </div>
      <div className="grid grid-cols-7">
        {cells.map((date) => {
          const items = [...(byDate.get(date) ?? [])].sort((a, b) => a.startAt.localeCompare(b.startAt));
          const inMonth = date.startsWith(month);
          const blocked = blocks.some((b) => {
            const span = blockSpan(b, date);
            return span && span.start === 0 && span.end >= 24 * 60;
          });
          const partial = !blocked && blocks.some((b) => blockSpan(b, date));
          return (
            <button
              key={date}
              type="button"
              onClick={() => onDay(date)}
              className={cx(
                'flex min-h-[78px] flex-col gap-1 border-b border-r border-slate-100 p-1 text-left transition hover:bg-brand-50/50 dark:border-slate-800 dark:hover:bg-slate-800/60 sm:min-h-[112px] sm:p-1.5',
                !inMonth && 'bg-slate-50/70 dark:bg-slate-950/40',
                blocked && 'bg-[repeating-linear-gradient(135deg,rgba(148,163,184,.18)_0_6px,transparent_6px_12px)]'
              )}
            >
              <span className="flex items-center justify-between">
                <span
                  className={cx(
                    'flex h-6 w-6 items-center justify-center rounded-full text-xs font-semibold',
                    date === today
                      ? 'bg-brand-600 text-white dark:bg-brand-500'
                      : inMonth
                        ? 'text-slate-800 dark:text-slate-100'
                        : 'text-slate-400 dark:text-slate-600'
                  )}
                >
                  {Number(date.slice(8))}
                </span>
                {(blocked || partial) && <Lock className="h-3 w-3 text-slate-400" aria-label="Con bloqueo" />}
              </span>
              {/* Celular: solo el número de citas */}
              {items.length > 0 && (
                <span className="rounded bg-brand-100 px-1 text-center text-[11px] font-semibold text-brand-800 dark:bg-brand-500/20 dark:text-brand-100 sm:hidden">
                  {items.length}
                </span>
              )}
              <span className="hidden flex-col gap-0.5 sm:flex">
                {items.slice(0, 3).map((a) => (
                  <span key={a.id} className={cx('truncate rounded border-l-2 px-1 py-px text-[11px]', STATUS_BLOCK[a.status])}>
                    <span className="tabular-nums opacity-75">{formatTime(a.startAt)}</span> {a.patientName.split(' ')[0]}
                  </span>
                ))}
                {items.length > 3 && <span className="px-1 text-[11px] font-semibold text-slate-500">+{items.length - 3} más</span>}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
