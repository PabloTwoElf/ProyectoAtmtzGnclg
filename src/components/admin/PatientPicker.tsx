'use client';

/** Buscador de pacientes por nombre o cédula (agenda, recetas y cobros). Si no está, se registra desde aquí. */
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Loader2, Search, UserPlus, X } from 'lucide-react';
import { api } from './api';
import { PatientFormModal } from './patients/PatientFormModal';
import { controlClass, cx } from './ui';
import { draftFromQuery } from '@/lib/medical/borrador';
import { initials } from '@/lib/medical/format';
import type { PatientListItem } from '@/lib/medical/types';

export interface PickedPatient {
  id: string;
  name: string;
  cedula: string;
  phone: string | null;
  allergies?: string | null;
}

export function toPicked(p: Pick<PatientListItem, 'id' | 'firstName' | 'lastName' | 'cedula' | 'phone' | 'allergies'>): PickedPatient {
  return { id: p.id, name: `${p.firstName} ${p.lastName}`, cedula: p.cedula, phone: p.phone, allergies: p.allergies };
}

export function PatientPicker({
  value,
  onChange,
  autoFocus,
  placeholder = 'Buscar por nombre o cédula…',
  allowCreate = true,
}: {
  value: PickedPatient | null;
  onChange: (patient: PickedPatient | null) => void;
  autoFocus?: boolean;
  placeholder?: string;
  /** Ofrecer "Registrar paciente nueva" (la agenda ya tiene su propia pestaña) */
  allowCreate?: boolean;
}) {
  const [creating, setCreating] = useState(false);
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<PatientListItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [open, setOpen] = useState(false);
  const [highlight, setHighlight] = useState(0);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (value) return;
    let cancelled = false;
    const timer = setTimeout(() => {
      setLoading(true);
      api<{ patients: PatientListItem[] }>(`/api/admin/patients?limit=8&q=${encodeURIComponent(query.trim())}`)
        .then((data) => {
          if (!cancelled) {
            setResults(data.patients);
            setHighlight(0);
          }
        })
        .catch(() => !cancelled && setResults([]))
        .finally(() => !cancelled && setLoading(false));
    }, query ? 250 : 0);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [query, value]);

  useEffect(() => {
    const onClick = (event: MouseEvent) => {
      if (box.current && !box.current.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', onClick);
    return () => document.removeEventListener('mousedown', onClick);
  }, []);

  if (value) {
    return (
      <div className="flex items-center gap-3 rounded-xl border border-brand-200 bg-brand-50/60 px-3 py-2 dark:border-brand-500/30 dark:bg-brand-500/10">
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-brand-600 text-[11px] font-bold text-white">
          {initials(value.name)}
        </span>
        <span className="min-w-0 flex-1 leading-tight">
          <span className="block truncate text-sm font-semibold text-slate-900 dark:text-white">{value.name}</span>
          <span className="block text-xs text-slate-500 dark:text-slate-400">CI {value.cedula}</span>
        </span>
        <button
          type="button"
          onClick={() => {
            onChange(null);
            setQuery('');
            setOpen(true);
          }}
          className="rounded-lg p-1.5 text-slate-400 hover:bg-white hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
          aria-label="Cambiar paciente"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
    );
  }

  const pick = (p: PatientListItem) => {
    onChange(toPicked(p));
    setOpen(false);
  };

  // La ficha nueva va en un portal: así no queda dentro del formulario de la receta o del cobro
  const createModal =
    allowCreate && creating
      ? createPortal(
          <PatientFormModal
            open
            draft={draftFromQuery(query)}
            onClose={() => setCreating(false)}
            onSaved={(patient) => {
              setCreating(false);
              setQuery('');
              onChange(toPicked(patient));
            }}
          />,
          document.body
        )
      : null;

  return (
    <div ref={box} className="relative">
      {createModal}
      <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden />
      <input
        type="search"
        value={query}
        autoFocus={autoFocus}
        onChange={(e) => {
          setQuery(e.target.value);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        onKeyDown={(e) => {
          if (!open || results.length === 0) return;
          if (e.key === 'ArrowDown') {
            e.preventDefault();
            setHighlight((h) => Math.min(h + 1, results.length - 1));
          } else if (e.key === 'ArrowUp') {
            e.preventDefault();
            setHighlight((h) => Math.max(h - 1, 0));
          } else if (e.key === 'Enter') {
            e.preventDefault();
            pick(results[highlight]);
          }
        }}
        placeholder={placeholder}
        className={cx(controlClass, 'pl-9')}
        role="combobox"
        aria-expanded={open}
        aria-autocomplete="list"
      />
      {loading && <Loader2 className="absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 animate-spin text-slate-400" aria-hidden />}
      {open && (
        <ul
          role="listbox"
          className="absolute z-30 mt-1 max-h-64 w-full overflow-y-auto rounded-xl border border-slate-200 bg-white p-1 shadow-xl dark:border-slate-700 dark:bg-slate-900"
        >
          {results.length === 0 && !loading && (
            <li className="px-3 pb-1 pt-3 text-sm text-slate-500 dark:text-slate-400">
              {query ? 'No está registrada todavía.' : 'No hay pacientes registradas.'}
            </li>
          )}
          {results.map((p, i) => (
            <li key={p.id} role="option" aria-selected={i === highlight}>
              <button
                type="button"
                onMouseEnter={() => setHighlight(i)}
                onClick={() => pick(p)}
                className={cx(
                  'flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left',
                  i === highlight ? 'bg-brand-50 dark:bg-slate-800' : ''
                )}
              >
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-slate-100 text-[11px] font-bold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                  {initials(`${p.firstName} ${p.lastName}`)}
                </span>
                <span className="min-w-0 flex-1 leading-tight">
                  <span className="block truncate text-sm font-semibold text-slate-800 dark:text-slate-100">
                    {p.firstName} {p.lastName}
                  </span>
                  <span className="block text-xs text-slate-500 dark:text-slate-400">
                    CI {p.cedula} · {p.phone}
                  </span>
                </span>
              </button>
            </li>
          ))}
          {allowCreate && !loading && (query.trim() || results.length === 0) && (
            <li>
              <button
                type="button"
                onClick={() => {
                  setOpen(false);
                  setCreating(true);
                }}
                className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm font-semibold text-brand-700 hover:bg-brand-50 dark:text-brand-200 dark:hover:bg-slate-800"
              >
                <UserPlus className="h-4 w-4 shrink-0" aria-hidden />
                <span className="min-w-0 truncate">
                  {query.trim() ? `Registrar “${query.trim()}” como paciente nueva` : 'Registrar paciente nueva'}
                </span>
              </button>
            </li>
          )}
        </ul>
      )}
    </div>
  );
}
