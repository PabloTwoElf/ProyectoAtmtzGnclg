'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Archive, Baby, ChevronRight, Search, TriangleAlert, UserPlus, Users } from 'lucide-react';
import { useApi } from '@/components/admin/api';
import { PatientFormModal } from '@/components/admin/patients/PatientFormModal';
import { Badge, Button, Card, EmptyState, LoadingBlock, Notice, PageHeader, Tabs, controlClass, cx } from '@/components/admin/ui';
import { ageFrom, pregnancyStatus } from '@/lib/medical/obstetrics';
import { tieneDato } from '@/lib/medical/autocompletar';
import { formatDateShort, initials } from '@/lib/medical/format';
import { todayInClinic } from '@/lib/schedule';
import type { PatientListItem } from '@/lib/medical/types';

type Filter = 'all' | 'pregnant' | 'archived';

export default function PatientsPage() {
  const router = useRouter();
  const today = todayInClinic();
  const [query, setQuery] = useState('');
  const [debounced, setDebounced] = useState('');
  const [filter, setFilter] = useState<Filter>('all');
  const [creating, setCreating] = useState(false);

  useEffect(() => {
    if (new URLSearchParams(window.location.search).get('nueva') === '1') setCreating(true);
  }, []);
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(query.trim()), 250);
    return () => clearTimeout(timer);
  }, [query]);

  const { data, error, loading } = useApi<{ patients: PatientListItem[] }>(
    `/api/admin/patients?limit=200&q=${encodeURIComponent(debounced)}${filter === 'archived' ? '&archived=1' : ''}`
  );

  const patients = useMemo(() => {
    const list = data?.patients ?? [];
    return filter === 'pregnant' ? list.filter((p) => p.pregnant) : list;
  }, [data, filter]);

  return (
    <>
      <PageHeader
        title="Pacientes"
        subtitle="Historias clínicas del consultorio."
        actions={
          <Button icon={UserPlus} onClick={() => setCreating(true)}>
            Nueva paciente
          </Button>
        }
      />

      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Buscar por nombre, apellido o cédula…"
            className={cx(controlClass, 'pl-9')}
            aria-label="Buscar paciente"
          />
        </div>
        <Tabs
          value={filter}
          onChange={setFilter}
          tabs={[
            { id: 'all', label: 'Activas', icon: Users },
            { id: 'pregnant', label: 'Embarazadas', icon: Baby },
            { id: 'archived', label: 'Archivadas', icon: Archive },
          ]}
        />
      </div>

      {error && <Notice tone="error">{error}</Notice>}

      <Card padded={false}>
        {loading && !data ? (
          <LoadingBlock />
        ) : patients.length === 0 ? (
          <EmptyState
            icon={Users}
            title={debounced ? 'Sin resultados' : filter === 'archived' ? 'No hay fichas archivadas' : 'Aún no hay pacientes'}
            text={debounced ? 'Prueba con otro nombre o con la cédula.' : 'Registra la primera paciente o espera las reservas de la web.'}
            action={
              !debounced && filter !== 'archived' ? (
                <Button icon={UserPlus} onClick={() => setCreating(true)}>
                  Nueva paciente
                </Button>
              ) : undefined
            }
          />
        ) : (
          <>
            {/* Escritorio: tabla */}
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-slate-100 text-left text-xs font-semibold uppercase tracking-wide text-slate-500 dark:border-slate-800 dark:text-slate-400">
                    <th className="px-5 py-3">Paciente</th>
                    <th className="px-3 py-3">Cédula</th>
                    <th className="px-3 py-3">Edad</th>
                    <th className="px-3 py-3">WhatsApp</th>
                    <th className="px-3 py-3">Estado</th>
                    <th className="px-3 py-3">Última consulta</th>
                    <th className="w-8" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {patients.map((p) => {
                    const pregnancy = pregnancyStatus(p, today);
                    const age = ageFrom(p.birthDate, today);
                    return (
                      <tr
                        key={p.id}
                        onClick={() => router.push(`/admin/pacientes/${p.id}`)}
                        className="cursor-pointer transition hover:bg-slate-50 dark:hover:bg-slate-800/50"
                      >
                        <td className="px-5 py-3">
                          <Link href={`/admin/pacientes/${p.id}`} className="flex items-center gap-3" onClick={(e) => e.stopPropagation()}>
                            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-brand-100 text-xs font-bold text-brand-700 dark:bg-brand-500/20 dark:text-brand-200">
                              {initials(`${p.firstName} ${p.lastName}`)}
                            </span>
                            <span className="min-w-0">
                              <span className="block truncate font-semibold text-slate-800 dark:text-slate-100">
                                {p.firstName} {p.lastName}
                              </span>
                              {tieneDato(p.allergies) && (
                                <span className="flex items-center gap-1 text-xs font-medium text-red-600 dark:text-red-400">
                                  <TriangleAlert className="h-3 w-3" aria-hidden /> Alergia: {p.allergies}
                                </span>
                              )}
                            </span>
                          </Link>
                        </td>
                        <td className="px-3 py-3 tabular-nums text-slate-600 dark:text-slate-300">{p.cedula}</td>
                        <td className="px-3 py-3 text-slate-600 dark:text-slate-300">{age !== null ? `${age} años` : '—'}</td>
                        <td className="px-3 py-3 tabular-nums text-slate-600 dark:text-slate-300">{p.phone}</td>
                        <td className="px-3 py-3">
                          {pregnancy ? (
                            <Badge tone="pink" icon={Baby}>
                              {pregnancy.weeks} sem {pregnancy.days} d
                            </Badge>
                          ) : p.archivedAt ? (
                            <Badge>Archivada</Badge>
                          ) : (
                            <span className="text-slate-400">—</span>
                          )}
                        </td>
                        <td className="px-3 py-3 text-slate-600 dark:text-slate-300">{formatDateShort(p.lastVisit)}</td>
                        <td className="pr-4 text-slate-300">
                          <ChevronRight className="h-4 w-4" />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Celular: tarjetas */}
            <ul className="divide-y divide-slate-100 dark:divide-slate-800 md:hidden">
              {patients.map((p) => {
                const pregnancy = pregnancyStatus(p, today);
                const age = ageFrom(p.birthDate, today);
                return (
                  <li key={p.id}>
                    <Link href={`/admin/pacientes/${p.id}`} className="flex items-center gap-3 px-4 py-3 active:bg-slate-50 dark:active:bg-slate-800">
                      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-brand-100 text-xs font-bold text-brand-700 dark:bg-brand-500/20 dark:text-brand-200">
                        {initials(`${p.firstName} ${p.lastName}`)}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-semibold text-slate-800 dark:text-slate-100">
                          {p.firstName} {p.lastName}
                        </span>
                        <span className="block truncate text-xs text-slate-500 dark:text-slate-400">
                          CI {p.cedula}
                          {age !== null && ` · ${age} años`}
                        </span>
                      </span>
                      {pregnancy && (
                        <Badge tone="pink" icon={Baby}>
                          {pregnancy.weeks}s
                        </Badge>
                      )}
                      <ChevronRight className="h-4 w-4 shrink-0 text-slate-300" />
                    </Link>
                  </li>
                );
              })}
            </ul>
            <p className="border-t border-slate-100 px-5 py-2.5 text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
              {patients.length} {patients.length === 1 ? 'paciente' : 'pacientes'}
            </p>
          </>
        )}
      </Card>

      <PatientFormModal
        open={creating}
        onClose={() => setCreating(false)}
        onSaved={(patient) => {
          setCreating(false);
          router.push(`/admin/pacientes/${patient.id}`);
        }}
      />
    </>
  );
}
