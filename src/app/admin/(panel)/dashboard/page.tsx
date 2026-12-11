'use client';

import Link from 'next/link';
import { Baby, CalendarCheck2, CalendarDays, CalendarPlus, ChevronRight, DollarSign, Pill, UserPlus, Users } from 'lucide-react';
import { useApi } from '@/components/admin/api';
import { useSesion } from '@/components/admin/sesion';
import { BarChart } from '@/components/admin/charts';
import { StatusBadge, WhatsAppButton } from '@/components/admin/appointment-ui';
import { ButtonLink, Card, EmptyState, LoadingBlock, Notice, PageHeader, StatCard } from '@/components/admin/ui';
import { capitalizeFirst, formatDateLong, formatTime, formatWeekdayShort } from '@/lib/schedule';
import { daysBetween } from '@/lib/medical/obstetrics';
import { formatDateShort, formatUsd, formatUsdCompact, relativeDays } from '@/lib/medical/format';
import type { DashboardData } from '@/lib/medical/types';

/** "Dr. Álex" para el doctor; el primer nombre para los demás ("Pablo", "Ana"). */
function saludoPara(name: string | undefined): string {
  if (!name) return 'bienvenido';
  const clean = name.replace(/\s*\(demo\)\s*$/i, '').trim();
  const title = clean.match(/^(dra?\.)\s+(\S+)/i);
  return title ? `${title[1]} ${title[2]}` : clean.split(/\s+/)[0];
}

function greeting(): string {
  const hour = Number(new Date().toLocaleTimeString('es-EC', { hour: '2-digit', hour12: false, timeZone: 'America/Guayaquil' }));
  return hour < 12 ? 'Buenos días' : hour < 19 ? 'Buenas tardes' : 'Buenas noches';
}

export default function DashboardPage() {
  const { data, error, loading } = useApi<DashboardData>('/api/admin/dashboard');
  const { user, puede } = useSesion();
  const clinica = puede('clinica');

  return (
    <>
      <PageHeader
        title={`${greeting()}, ${saludoPara(user?.name)}`}
        subtitle={data ? `Resumen del consultorio · ${capitalizeFirst(formatDateLong(data.today))}` : 'Resumen del consultorio'}
        actions={
          <>
            <ButtonLink href="/admin/pacientes?nueva=1" variant="outline" icon={UserPlus}>
              Nueva paciente
            </ButtonLink>
            <ButtonLink href="/admin/agenda?nueva=1" icon={CalendarPlus}>
              Nueva cita
            </ButtonLink>
          </>
        }
      />

      {error && <Notice tone="error">{error}</Notice>}
      {loading && !data && <LoadingBlock />}

      {data && (
        <div className="space-y-5">
          {/* Indicadores */}
          <div className="grid grid-cols-1 gap-3 min-[420px]:grid-cols-2 xl:grid-cols-4 sm:gap-4">
            <StatCard
              label="Citas de hoy"
              value={data.kpis.appointmentsToday}
              hint={data.kpis.pendingToday ? `${data.kpis.pendingToday} por confirmar` : 'Todas confirmadas'}
              icon={CalendarDays}
              tone="purple"
              href="/admin/agenda"
            />
            <StatCard
              label="Pacientes registradas"
              value={data.kpis.patients.toLocaleString('es-EC')}
              hint={`+${data.kpis.newPatientsMonth} este mes`}
              icon={Users}
              tone="teal"
              href="/admin/pacientes"
            />
            <StatCard
              label="Ingresos del mes"
              value={formatUsd(data.kpis.incomeMonth)}
              hint={data.kpis.pendingMonth ? `${formatUsd(data.kpis.pendingMonth)} por cobrar` : 'Sin cobros pendientes'}
              icon={DollarSign}
              tone="amber"
              href="/admin/facturacion"
            />
            <StatCard
              label="Recetas emitidas"
              value={data.kpis.prescriptionsMonth}
              hint="En este mes"
              icon={Pill}
              tone="pink"
              href={clinica ? '/admin/recetas' : undefined}
            />
          </div>

          {/* Semana */}
          <div className="grid gap-4 lg:grid-cols-2">
            <Card title="Citas por día" subtitle="Semana actual, de lunes a domingo (sin canceladas)">
              <BarChart
                caption="Citas por día en la semana actual"
                color="purple"
                format={(v) => `${v} ${v === 1 ? 'cita' : 'citas'}`}
                axisFormat={(v) => String(Math.round(v))}
                data={data.week.map((d) => ({
                  label: capitalizeFirst(formatWeekdayShort(d.date)),
                  title: capitalizeFirst(formatDateLong(d.date)),
                  value: d.appointments,
                  highlight: d.date === data.today,
                }))}
              />
            </Card>
            <Card title="Ingresos cobrados por día" subtitle="Semana actual, en dólares (solo cobros pagados)">
              <BarChart
                caption="Ingresos cobrados por día en la semana actual"
                color="teal"
                format={formatUsd}
                axisFormat={formatUsdCompact}
                data={data.week.map((d) => ({
                  label: capitalizeFirst(formatWeekdayShort(d.date)),
                  title: capitalizeFirst(formatDateLong(d.date)),
                  value: d.income,
                  highlight: d.date === data.today,
                }))}
              />
            </Card>
          </div>

          <div className="grid gap-4 lg:grid-cols-3">
            {/* Citas de hoy */}
            <Card
              className="lg:col-span-2"
              title="Próximas citas de hoy"
              subtitle={`${data.todayAppointments.length} ${data.todayAppointments.length === 1 ? 'cita' : 'citas'} en la agenda`}
              actions={
                <Link href="/admin/agenda" className="inline-flex items-center text-sm font-semibold text-brand-600 hover:text-brand-800 dark:text-brand-300">
                  Ver agenda <ChevronRight className="h-4 w-4" />
                </Link>
              }
              padded={false}
            >
              {data.todayAppointments.length === 0 ? (
                <EmptyState icon={CalendarCheck2} title="No hay citas para hoy" text="Las reservas de la web y las que agendes aparecerán aquí." />
              ) : (
                <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                  {data.todayAppointments.map((apt) => (
                    <li key={apt.id} className="flex flex-wrap items-center gap-3 px-4 py-3 sm:flex-nowrap sm:px-5">
                      <div className="w-14 shrink-0 text-center">
                        <p className="text-base font-semibold tabular-nums text-slate-900 dark:text-white">{formatTime(apt.startAt)}</p>
                        <p className="text-[11px] text-slate-400">{formatTime(apt.endAt)}</p>
                      </div>
                      <div className="min-w-0 flex-1">
                        <Link
                          href={`/admin/pacientes/${apt.patientId}`}
                          className="block truncate font-semibold text-slate-800 hover:text-brand-700 dark:text-slate-100 dark:hover:text-brand-300"
                        >
                          {apt.patientName}
                        </Link>
                        <p className="truncate text-sm text-slate-500 dark:text-slate-400">{apt.serviceName ?? 'Consulta'}</p>
                      </div>
                      <div className="flex items-center gap-2">
                        <StatusBadge status={apt.status} />
                        {apt.status !== 'COMPLETED' && <WhatsAppButton appointment={apt} size="icon" />}
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </Card>

            {/* Próximos partos */}
            <Card title="Próximos partos" subtitle="Embarazadas por fecha probable de parto" padded={false}>
              {data.upcomingBirths.length === 0 ? (
                <EmptyState icon={Baby} title="Sin embarazos en control" text="Marca a la paciente como embarazada y registra su FUM." />
              ) : (
                <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                  {data.upcomingBirths.map((b) => {
                    const left = daysBetween(data.today, b.fpp);
                    return (
                      <li key={b.patientId}>
                        <Link
                          href={`/admin/pacientes/${b.patientId}`}
                          className="flex items-center gap-3 px-4 py-3 transition hover:bg-slate-50 dark:hover:bg-slate-800/60 sm:px-5"
                        >
                          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-blush-100 text-blush-600 dark:bg-blush-500/15 dark:text-blush-300">
                            <Baby className="h-4 w-4" aria-hidden />
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-sm font-semibold text-slate-800 dark:text-slate-100">{b.name}</span>
                            <span className="block text-xs text-slate-500 dark:text-slate-400">
                              {b.weeks} sem {b.days} d · FPP {formatDateShort(b.fpp)}
                            </span>
                          </span>
                          <span className="shrink-0 text-right text-xs font-semibold text-slate-600 dark:text-slate-300">{relativeDays(left)}</span>
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              )}
            </Card>
          </div>
        </div>
      )}
    </>
  );
}
