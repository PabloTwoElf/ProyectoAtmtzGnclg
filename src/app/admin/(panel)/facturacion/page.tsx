'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  Banknote,
  CheckCircle2,
  CircleDollarSign,
  Clock3,
  CreditCard,
  FileDown,
  FileSpreadsheet,
  Hash,
  Landmark,
  MoreHorizontal,
  Pencil,
  Plus,
  Receipt,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import { ApiError, api, useApi } from '@/components/admin/api';
import { ChargeModal } from '@/components/admin/billing/ChargeModal';
import { BarChart } from '@/components/admin/charts';
import { downloadBlob } from '@/components/admin/files';
import { invoiceFileName, invoicePdf, type Emisor } from '@/components/admin/pdf';
import { Badge, Button, Card, EmptyState, Input, LoadingBlock, Modal, Notice, PageHeader, StatCard, cx, useToast } from '@/components/admin/ui';
import { folio, formatDateShort, formatUsd, formatUsdCompact } from '@/lib/medical/format';
import { daysBetween } from '@/lib/medical/obstetrics';
import { addDays, capitalizeFirst, formatDateLong, todayInClinic, weekdayOf } from '@/lib/schedule';
import { PAYMENT_METHOD_LABEL, type Charge, type PaymentMethod } from '@/lib/medical/types';

type Preset = 'hoy' | 'semana' | 'mes' | 'anterior' | 'otro';

function presetRange(preset: Preset, today: string): { from: string; to: string } {
  if (preset === 'hoy') return { from: today, to: today };
  if (preset === 'semana') {
    const monday = addDays(today, -((weekdayOf(today) + 6) % 7));
    return { from: monday, to: addDays(monday, 6) };
  }
  const [y, m] = today.split('-').map(Number);
  if (preset === 'anterior') {
    const first = new Date(Date.UTC(y, m - 2, 1)).toISOString().slice(0, 10);
    return { from: first, to: addDays(`${today.slice(0, 8)}01`, -1) };
  }
  const next = new Date(Date.UTC(y, m, 1)).toISOString().slice(0, 10);
  return { from: `${today.slice(0, 8)}01`, to: addDays(next, -1) };
}

const METHOD_ICON: Record<PaymentMethod, typeof Banknote> = { EFECTIVO: Banknote, TRANSFERENCIA: Landmark, TARJETA: CreditCard };
const round = (n: number) => Math.round(n * 100) / 100;

function csvCell(value: string | number | null | undefined) {
  const text = value === null || value === undefined ? '' : String(value);
  return /[";\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

export default function BillingPage() {
  const toast = useToast();
  const today = todayInClinic();
  const [preset, setPreset] = useState<Preset>('mes');
  const [custom, setCustom] = useState(presetRange('mes', today));
  const range = preset === 'otro' ? custom : presetRange(preset, today);
  const [modal, setModal] = useState<{ charge: Charge | null; patientId: string | null } | null>(null);
  const [menu, setMenu] = useState<string | null>(null);
  const [sri, setSri] = useState<{ charge: Charge; mensajes: string[]; clave?: string } | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  useEffect(() => {
    const id = new URLSearchParams(window.location.search).get('paciente');
    if (id) setModal({ charge: null, patientId: id });
  }, []);
  useEffect(() => {
    if (!menu) return;
    const close = () => setMenu(null);
    document.addEventListener('click', close);
    return () => document.removeEventListener('click', close);
  }, [menu]);

  const valid = range.from <= range.to;
  const { data, error, loading, reload } = useApi<{ charges: Charge[]; emisor: Emisor; sriConectado: boolean }>(
    valid ? `/api/admin/charges?from=${range.from}&to=${range.to}` : null
  );
  const charges = data?.charges ?? [];

  const summary = useMemo(() => {
    const paid = charges.filter((c) => c.status === 'PAGADO');
    const byMethod = (['EFECTIVO', 'TRANSFERENCIA', 'TARJETA'] as PaymentMethod[]).map((method) => ({
      method,
      total: round(paid.filter((c) => c.method === method).reduce((s, c) => s + c.amount, 0)),
      count: paid.filter((c) => c.method === method).length,
    }));
    const days = new Map<string, { date: string; count: number; paid: number; pending: number; methods: Record<PaymentMethod, number> }>();
    for (const c of charges) {
      const day = days.get(c.chargedOn) ?? { date: c.chargedOn, count: 0, paid: 0, pending: 0, methods: { EFECTIVO: 0, TRANSFERENCIA: 0, TARJETA: 0 } };
      day.count++;
      if (c.status === 'PAGADO') {
        day.paid = round(day.paid + c.amount);
        day.methods[c.method] = round(day.methods[c.method] + c.amount);
      } else day.pending = round(day.pending + c.amount);
      days.set(c.chargedOn, day);
    }
    return {
      paid: round(paid.reduce((s, c) => s + c.amount, 0)),
      pending: round(charges.filter((c) => c.status === 'PENDIENTE').reduce((s, c) => s + c.amount, 0)),
      count: charges.length,
      average: paid.length ? round(paid.reduce((s, c) => s + c.amount, 0) / paid.length) : 0,
      byMethod,
      days: Array.from(days.values()).sort((a, b) => b.date.localeCompare(a.date)),
    };
  }, [charges]);

  const span = valid ? daysBetween(range.from, range.to) + 1 : 0;
  const chartData =
    span > 1 && span <= 62
      ? Array.from({ length: span }, (_, i) => {
          const date = addDays(range.from, i);
          const day = summary.days.find((d) => d.date === date);
          return {
            label: span <= 7 ? capitalizeFirst(formatDateLong(date).slice(0, 3)) : String(Number(date.slice(8))),
            title: capitalizeFirst(formatDateLong(date)),
            value: day?.paid ?? 0,
            highlight: date === today,
          };
        })
      : null;

  async function markPaid(c: Charge) {
    try {
      await api(`/api/admin/charges/${c.id}`, { method: 'PATCH', body: { status: 'PAGADO' } });
      toast('Cobro marcado como pagado');
      reload();
    } catch (err) {
      toast((err as Error).message, 'error');
    }
  }

  async function remove(c: Charge) {
    if (!window.confirm(`¿Eliminar el cobro ${folio('C', c.folio)} por ${formatUsd(c.amount)}?`)) return;
    try {
      await api(`/api/admin/charges/${c.id}`, { method: 'DELETE' });
      toast('Cobro eliminado');
      reload();
    } catch (err) {
      toast((err as Error).message, 'error');
    }
  }

  async function prefactura(c: Charge) {
    if (!data) return;
    setBusy(`pdf-${c.id}`);
    try {
      downloadBlob(await invoicePdf(c, data.emisor), invoiceFileName(c));
    } catch {
      toast('No se pudo generar la pre-factura', 'error');
    } finally {
      setBusy(null);
    }
  }

  async function emitir(c: Charge) {
    if (!c.billing) {
      toast('Primero completa los datos de facturación (Editar cobro)', 'error');
      setModal({ charge: c, patientId: null });
      return;
    }
    setBusy(`sri-${c.id}`);
    try {
      const result = await api<{ mensajes: string[]; estado: string }>(`/api/admin/charges/${c.id}/factura`, { method: 'POST' });
      setSri({ charge: c, mensajes: result.mensajes });
      reload();
    } catch (err) {
      if (err instanceof ApiError && (err.status === 501 || err.status === 422)) {
        setSri({ charge: c, mensajes: err.data.mensajes ?? [err.message], clave: err.data.claveAccesoMuestra });
      } else toast((err as Error).message, 'error');
    } finally {
      setBusy(null);
    }
  }

  function exportCsv() {
    const header = ['Folio', 'Fecha', 'Paciente', 'Concepto', 'Método', 'Estado', 'Monto', 'Identificación', 'Razón social', 'Notas'];
    const rows = charges.map((c) => [
      folio('C', c.folio),
      c.chargedOn,
      c.patientName ?? '',
      c.concept,
      PAYMENT_METHOD_LABEL[c.method],
      c.status === 'PAGADO' ? 'Pagado' : 'Pendiente',
      c.amount.toFixed(2).replace('.', ','),
      c.billing?.idNumber ?? '',
      c.billing?.name ?? '',
      c.notes ?? '',
    ]);
    // Punto y coma + BOM: Excel en español lo abre bien
    const csv = '﻿' + [header, ...rows].map((r) => r.map(csvCell).join(';')).join('\r\n');
    downloadBlob(new Blob([csv], { type: 'text/csv;charset=utf-8' }), `caja-${range.from}-a-${range.to}.csv`);
  }

  const presets: Array<{ id: Preset; label: string }> = [
    { id: 'hoy', label: 'Hoy' },
    { id: 'semana', label: 'Esta semana' },
    { id: 'mes', label: 'Este mes' },
    { id: 'anterior', label: 'Mes anterior' },
    { id: 'otro', label: 'Fechas…' },
  ];

  return (
    <>
      <PageHeader
        title="Facturación y caja"
        subtitle="Cobros del consultorio, cierre de caja y pre-facturas."
        actions={
          <>
            <Button variant="outline" icon={FileSpreadsheet} onClick={exportCsv} disabled={!charges.length}>
              Exportar CSV
            </Button>
            <Button icon={Plus} onClick={() => setModal({ charge: null, patientId: null })}>
              Registrar cobro
            </Button>
          </>
        }
      />

      {/* Filtro de fechas */}
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <div className="-mx-1 flex gap-1 overflow-x-auto px-1">
          {presets.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => {
                if (p.id === 'otro') setCustom(range);
                setPreset(p.id);
              }}
              className={cx(
                'shrink-0 rounded-xl px-3.5 py-2 text-sm font-semibold transition',
                preset === p.id
                  ? 'bg-brand-600 text-white dark:bg-brand-500'
                  : 'bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-50 dark:bg-slate-900 dark:text-slate-300 dark:ring-slate-700 dark:hover:bg-slate-800'
              )}
            >
              {p.label}
            </button>
          ))}
        </div>
        {preset === 'otro' ? (
          <div className="flex items-center gap-2">
            <Input type="date" value={custom.from} onChange={(e) => setCustom({ ...custom, from: e.target.value })} className="w-40" aria-label="Desde" />
            <span className="text-slate-400">a</span>
            <Input type="date" value={custom.to} onChange={(e) => setCustom({ ...custom, to: e.target.value })} className="w-40" aria-label="Hasta" />
          </div>
        ) : (
          <span className="text-sm text-slate-500 dark:text-slate-400">
            {range.from === range.to ? formatDateShort(range.from) : `${formatDateShort(range.from)} – ${formatDateShort(range.to)}`}
          </span>
        )}
      </div>

      {!valid && <Notice tone="warning">La fecha inicial es posterior a la final.</Notice>}
      {error && <Notice tone="error">{error}</Notice>}
      {loading && !data && <LoadingBlock />}

      {data && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 gap-3 min-[420px]:grid-cols-2 xl:grid-cols-4">
            <StatCard label="Cobrado" value={formatUsd(summary.paid)} hint="Solo cobros pagados" icon={CircleDollarSign} tone="teal" />
            <StatCard label="Por cobrar" value={formatUsd(summary.pending)} hint="Cobros pendientes" icon={Clock3} tone="amber" />
            <StatCard label="Cobros" value={summary.count} hint="Registrados en el periodo" icon={Hash} tone="purple" />
            <StatCard label="Promedio por cobro" value={formatUsd(summary.average)} hint="Sobre lo cobrado" icon={Receipt} tone="pink" />
          </div>

          <div className="grid gap-4 lg:grid-cols-3">
            <Card title="Por método de pago" subtitle="Montos cobrados en el periodo">
              <ul className="space-y-3">
                {summary.byMethod.map(({ method, total, count }) => {
                  const Icon = METHOD_ICON[method];
                  const pct = summary.paid ? (total / summary.paid) * 100 : 0;
                  return (
                    <li key={method}>
                      <div className="flex items-center gap-2 text-sm">
                        <Icon className="h-4 w-4 text-slate-400" aria-hidden />
                        <span className="flex-1 font-medium text-slate-700 dark:text-slate-200">
                          {PAYMENT_METHOD_LABEL[method]} <span className="font-normal text-slate-400">({count})</span>
                        </span>
                        <span className="font-semibold tabular-nums text-slate-900 dark:text-white">{formatUsd(total)}</span>
                      </div>
                      <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                        <div className="h-full rounded-full bg-[#2A9D8F]" style={{ width: `${pct}%` }} />
                      </div>
                    </li>
                  );
                })}
              </ul>
            </Card>
            <Card className="lg:col-span-2" title="Cobrado por día" subtitle="En dólares, solo cobros pagados">
              {chartData ? (
                <BarChart caption="Monto cobrado por día" color="teal" format={formatUsd} axisFormat={formatUsdCompact} data={chartData} />
              ) : (
                <p className="py-8 text-center text-sm text-slate-500 dark:text-slate-400">
                  {span === 1 ? `Total del día: ${formatUsd(summary.paid)}` : 'Elige un periodo de hasta 2 meses para ver el gráfico.'}
                </p>
              )}
            </Card>
          </div>

          {/* Caja diaria */}
          <Card title="Caja diaria" subtitle="Cierre por día del periodo" padded={false}>
            {summary.days.length === 0 ? (
              <EmptyState icon={Receipt} title="Sin cobros en el periodo" />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[640px] text-sm">
                  <thead>
                    <tr className="border-b border-slate-100 text-left text-xs font-semibold uppercase tracking-wide text-slate-500 dark:border-slate-800 dark:text-slate-400">
                      <th className="px-5 py-2.5">Día</th>
                      <th className="px-3 py-2.5 text-right">Cobros</th>
                      <th className="px-3 py-2.5 text-right">Efectivo</th>
                      <th className="px-3 py-2.5 text-right">Transferencia</th>
                      <th className="px-3 py-2.5 text-right">Tarjeta</th>
                      <th className="px-3 py-2.5 text-right">Pendiente</th>
                      <th className="px-5 py-2.5 text-right">Total cobrado</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 tabular-nums dark:divide-slate-800">
                    {summary.days.map((d) => (
                      <tr key={d.date}>
                        <td className="px-5 py-2.5 font-medium text-slate-800 dark:text-slate-100">{capitalizeFirst(formatDateLong(d.date))}</td>
                        <td className="px-3 py-2.5 text-right text-slate-600 dark:text-slate-300">{d.count}</td>
                        <td className="px-3 py-2.5 text-right text-slate-600 dark:text-slate-300">{formatUsd(d.methods.EFECTIVO)}</td>
                        <td className="px-3 py-2.5 text-right text-slate-600 dark:text-slate-300">{formatUsd(d.methods.TRANSFERENCIA)}</td>
                        <td className="px-3 py-2.5 text-right text-slate-600 dark:text-slate-300">{formatUsd(d.methods.TARJETA)}</td>
                        <td className="px-3 py-2.5 text-right text-amber-700 dark:text-amber-300">{d.pending ? formatUsd(d.pending) : '—'}</td>
                        <td className="px-5 py-2.5 text-right font-semibold text-slate-900 dark:text-white">{formatUsd(d.paid)}</td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr className="border-t-2 border-slate-200 font-semibold dark:border-slate-700">
                      <td className="px-5 py-3 text-slate-900 dark:text-white">Total del periodo</td>
                      <td className="px-3 py-3 text-right">{summary.count}</td>
                      {summary.byMethod.map((m) => (
                        <td key={m.method} className="px-3 py-3 text-right">
                          {formatUsd(m.total)}
                        </td>
                      ))}
                      <td className="px-3 py-3 text-right text-amber-700 dark:text-amber-300">{formatUsd(summary.pending)}</td>
                      <td className="px-5 py-3 text-right text-slate-900 dark:text-white">{formatUsd(summary.paid)}</td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            )}
          </Card>

          {/* Cobros */}
          <Card title="Cobros" subtitle={data.sriConectado ? 'Facturación electrónica conectada' : 'Pre-factura en PDF · Facturación electrónica del SRI pendiente de conectar'} padded={false}>
            {charges.length === 0 ? (
              <EmptyState
                icon={Receipt}
                title="Sin cobros"
                action={
                  <Button icon={Plus} onClick={() => setModal({ charge: null, patientId: null })}>
                    Registrar cobro
                  </Button>
                }
              />
            ) : (
              <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                {charges.map((c) => (
                  <li key={c.id} className="flex flex-wrap items-center gap-x-3 gap-y-2 px-4 py-3 sm:flex-nowrap sm:px-5">
                    <div className="min-w-0 flex-1 basis-full sm:basis-auto">
                      <p className="truncate font-medium text-slate-800 dark:text-slate-100">{c.concept}</p>
                      <p className="truncate text-xs text-slate-500 dark:text-slate-400">
                        {folio('C', c.folio)} · {formatDateShort(c.chargedOn)} ·{' '}
                        {c.patientId ? (
                          <Link href={`/admin/pacientes/${c.patientId}?tab=cobros`} className="hover:underline">
                            {c.patientName}
                          </Link>
                        ) : (
                          c.billing?.name ?? 'Sin paciente'
                        )}{' '}
                        · {PAYMENT_METHOD_LABEL[c.method]}
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5">
                      {c.invoiceStatus === 'AUTORIZADA' ? (
                        <Badge tone="blue" icon={ShieldCheck}>
                          Facturada
                        </Badge>
                      ) : c.billing ? (
                        <Badge tone="gray">Con datos</Badge>
                      ) : null}
                      <Badge tone={c.status === 'PAGADO' ? 'green' : 'amber'}>{c.status === 'PAGADO' ? 'Pagado' : 'Pendiente'}</Badge>
                    </div>
                    <span className="w-24 text-right font-semibold tabular-nums text-slate-900 dark:text-white">{formatUsd(c.amount)}</span>
                    <div className="relative flex items-center gap-1">
                      <Button variant="ghost" size="icon" title="Pre-factura PDF" aria-label={`Pre-factura de ${folio('C', c.folio)}`} loading={busy === `pdf-${c.id}`} onClick={() => prefactura(c)}>
                        {busy !== `pdf-${c.id}` && <FileDown className="h-4 w-4" />}
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        aria-label="Más acciones"
                        onClick={(e) => {
                          e.stopPropagation();
                          setMenu(menu === c.id ? null : c.id);
                        }}
                      >
                        <MoreHorizontal className="h-4 w-4" />
                      </Button>
                      {menu === c.id && (
                        <div className="absolute right-0 top-10 z-20 w-56 rounded-xl border border-slate-200 bg-white p-1 shadow-xl dark:border-slate-700 dark:bg-slate-900">
                          {c.status === 'PENDIENTE' && (
                            <MenuItem icon={CheckCircle2} onClick={() => markPaid(c)}>
                              Marcar como pagado
                            </MenuItem>
                          )}
                          <MenuItem icon={Pencil} onClick={() => setModal({ charge: c, patientId: null })}>
                            Editar / datos de facturación
                          </MenuItem>
                          <MenuItem icon={ShieldCheck} onClick={() => emitir(c)}>
                            Emitir factura SRI
                          </MenuItem>
                          {c.invoiceStatus !== 'AUTORIZADA' && (
                            <MenuItem icon={Trash2} danger onClick={() => remove(c)}>
                              Eliminar cobro
                            </MenuItem>
                          )}
                        </div>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
      )}

      <ChargeModal
        open={modal !== null}
        charge={modal?.charge}
        initialPatientId={modal?.patientId}
        onClose={() => setModal(null)}
        onSaved={() => {
          setModal(null);
          reload();
        }}
      />

      <Modal
        open={sri !== null}
        onClose={() => setSri(null)}
        title="Factura electrónica (SRI)"
        subtitle={sri ? `${folio('C', sri.charge.folio)} · ${formatUsd(sri.charge.amount)}` : undefined}
        footer={
          <>
            {sri && (
              <Button variant="outline" icon={FileDown} onClick={() => prefactura(sri.charge)}>
                Descargar pre-factura
              </Button>
            )}
            <Button onClick={() => setSri(null)}>Entendido</Button>
          </>
        }
      >
        {sri && (
          <div className="space-y-3 text-sm">
            <ul className="list-disc space-y-1 pl-5 text-slate-700 dark:text-slate-200">
              {sri.mensajes.map((m, i) => (
                <li key={i}>{m}</li>
              ))}
            </ul>
            {sri.clave && (
              <div className="rounded-xl bg-slate-50 p-3 dark:bg-slate-800/60">
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Clave de acceso de ejemplo (49 dígitos)</p>
                <p className="mt-1 break-all font-mono text-xs text-slate-800 dark:text-slate-100">{sri.clave}</p>
              </div>
            )}
            <Notice tone="info">
              El servicio de facturación electrónica está listo en <code>src/server/sri</code>: solo falta conectar un proveedor
              autorizado (o el certificado de firma .p12) y configurar <code>SRI_RUC</code> y <code>SRI_PROVIDER</code>.
            </Notice>
          </div>
        )}
      </Modal>
    </>
  );
}

function MenuItem({ icon: Icon, children, onClick, danger }: { icon: typeof Pencil; children: string; onClick: () => void; danger?: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cx(
        'flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm font-medium',
        danger ? 'text-red-600 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-500/10' : 'text-slate-700 hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-slate-800'
      )}
    >
      <Icon className="h-4 w-4" aria-hidden /> {children}
    </button>
  );
}
