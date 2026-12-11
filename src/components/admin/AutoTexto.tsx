'use client';

/**
 * Campo de texto que aprende de lo que el doctor ya escribió (ver lib/medical/autocompletar.ts).
 *
 * - Mientras escribe, sugiere frases usadas antes (las más usadas primero) y frases de partida.
 * - Tab completa la primera sugerencia; ↑↓ eligen otra y Enter la pone; Esc cierra la lista.
 * - Con el campo vacío muestra botones rápidos ("Niega", "Sí presenta:") donde tiene sentido.
 * - En los antecedentes completa por tramos: "Sí presenta: hipertensión, diab" → completa "diab".
 */
import { useEffect, useMemo, useReducer, useRef, useState, type KeyboardEvent, type Ref } from 'react';
import { Sparkles } from 'lucide-react';
import { api } from './api';
import { Input, Textarea, cx } from './ui';
import { RAPIDOS, buscar, completar, normalizar, sugerencias, tieneDato, tramoActual, tramos, type Aprendido, type Campo } from '@/lib/medical/autocompletar';

// ---------------------------------------------------------------------------
// Lo aprendido se pide una vez por visita y se renueva al guardar algo
// ---------------------------------------------------------------------------

let cache: Aprendido | null = null;
let pending: Promise<void> | null = null;
const listeners = new Set<() => void>();

function cargar() {
  if (pending) return pending;
  pending = api<Aprendido>('/api/admin/autocompletar')
    .then((data) => {
      cache = data;
    })
    .catch(() => {
      pending = null; // sin conexión: quedan las frases de partida y se reintenta la próxima vez
    })
    .finally(() => listeners.forEach((listener) => listener()));
  return pending;
}

/** Llamar después de guardar: lo nuevo se aprende y aparece como sugerencia. */
export function olvidarAprendido() {
  pending = null;
  if (listeners.size) void cargar();
}

export function useAprendido(): Aprendido | null {
  const [, refresh] = useReducer((x: number) => x + 1, 0);
  useEffect(() => {
    listeners.add(refresh);
    if (!pending) void cargar();
    return () => {
      listeners.delete(refresh);
    };
  }, []);
  return cache;
}

// ---------------------------------------------------------------------------

type Control = HTMLInputElement | HTMLTextAreaElement;

export function AutoTexto({
  campo,
  value,
  onChange,
  onElegir,
  multiline = false,
  rows = 2,
  entero = false,
  extra,
  rapidos = true,
  placeholder,
  className,
  id,
  maxLength,
  'aria-label': ariaLabel,
  'aria-invalid': ariaInvalid,
}: {
  campo: Campo;
  value: string;
  onChange: (value: string) => void;
  /** Se llama al elegir una sugerencia (p. ej. para llenar la dosis de un medicamento) */
  onElegir?: (texto: string) => void;
  multiline?: boolean;
  rows?: number;
  /** Completa el campo entero, no por tramos (medicamentos, dosis…) */
  entero?: boolean;
  /** Más frases de partida (p. ej. la lista de medicamentos) */
  extra?: string[];
  rapidos?: boolean;
  placeholder?: string;
  className?: string;
  id?: string;
  maxLength?: number;
  'aria-label'?: string;
  'aria-invalid'?: boolean;
}) {
  const aprendido = useAprendido();
  const ref = useRef<Control>(null);
  const [focused, setFocused] = useState(false);
  const [abierta, setAbierta] = useState(false);
  const [cursor, setCursor] = useState(value.length);
  const [activo, setActivo] = useState(-1);
  const caretPendiente = useRef<number | null>(null);

  const lista = useMemo(() => sugerencias(campo, aprendido, extra), [campo, aprendido, extra]);

  const posicion = Math.min(cursor, value.length);
  const tramo = entero
    ? { inicio: 0, consulta: value.slice(0, posicion).trim(), trasSeparador: false }
    : tramoActual(value, posicion);
  // Lista vacía de consulta: solo justo después de "Sí presenta:" o de una coma (para seguir la lista)
  const trasLista = !entero && tramo.consulta === '' && /[,;:]\s*$/.test(value.slice(0, posicion));
  // Después de "Sí presenta:" o de una coma ya no tiene sentido ofrecer "Niega" ni otra vez "Sí presenta"
  // y tampoco lo que ya está escrito en la lista
  const continuacion = !entero && tramo.trasSeparador;
  const escritos = continuacion ? tramos(value.slice(0, tramo.inicio)).map(normalizar).join('|') : '';
  const candidatas = useMemo(() => {
    if (!continuacion) return lista;
    const ya = new Set(escritos.split('|'));
    return lista.filter((s) => {
      const n = normalizar(s.texto);
      return tieneDato(s.texto) && n !== 'si presenta' && !n.startsWith('niega ') && !ya.has(n);
    });
  }, [continuacion, escritos, lista]);
  const items = focused && abierta && (tramo.consulta.length >= 1 || trasLista) ? buscar(candidatas, tramo.consulta, 6) : [];
  const visible = items.length > 0;

  // Coloca el cursor después de completar (cuando React ya pintó el valor nuevo)
  useEffect(() => {
    if (caretPendiente.current === null || !ref.current) return;
    const pos = caretPendiente.current;
    caretPendiente.current = null;
    ref.current.setSelectionRange(pos, pos);
  }, [value]);

  useEffect(() => setActivo(-1), [tramo.consulta, visible]);

  function elegir(texto: string) {
    const resultado = entero ? { texto, cursor: texto.length } : completar(value, posicion, texto);
    caretPendiente.current = resultado.cursor;
    setCursor(resultado.cursor);
    onChange(resultado.texto);
    // "Sí presenta:" deja la lista abierta para elegir el antecedente
    setAbierta(/:\s*$/.test(texto));
    onElegir?.(texto);
  }

  function rapido(texto: string) {
    const nuevo = /:$/.test(texto) ? `${texto} ` : texto;
    caretPendiente.current = nuevo.length;
    setCursor(nuevo.length);
    onChange(nuevo);
    setAbierta(/:$/.test(texto));
    ref.current?.focus();
  }

  function onKeyDown(event: KeyboardEvent<Control>) {
    if (!visible) return;
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      setActivo((a) => Math.min(a + 1, items.length - 1));
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      setActivo((a) => Math.max(a - 1, -1));
    } else if (event.key === 'Tab' && !event.shiftKey && (tramo.consulta || activo >= 0)) {
      event.preventDefault();
      elegir(items[Math.max(activo, 0)].texto);
    } else if (event.key === 'Enter' && activo >= 0) {
      event.preventDefault();
      elegir(items[activo].texto);
    } else if (event.key === 'Escape') {
      // Cierra solo la lista, no la ventana
      event.preventDefault();
      event.stopPropagation();
      event.nativeEvent.stopImmediatePropagation();
      setAbierta(false);
    }
  }

  const comunes = {
    id,
    value,
    placeholder,
    maxLength,
    'aria-label': ariaLabel,
    'aria-invalid': ariaInvalid,
    'aria-autocomplete': 'list' as const,
    'aria-expanded': visible,
    autoComplete: 'off',
    onChange: (event: { target: { value: string; selectionStart: number | null } }) => {
      setCursor(event.target.selectionStart ?? event.target.value.length);
      setAbierta(true);
      onChange(event.target.value);
    },
    onSelect: (event: { currentTarget: Control }) => setCursor(event.currentTarget.selectionStart ?? value.length),
    onFocus: () => setFocused(true),
    onBlur: () => {
      setFocused(false);
      setAbierta(false);
    },
    onKeyDown,
  };

  const botones = rapidos && !value.trim() ? RAPIDOS[campo] ?? [] : [];

  return (
    <div className={cx('relative', className)}>
      {multiline ? (
        <Textarea ref={ref as Ref<HTMLTextAreaElement>} rows={rows} {...comunes} />
      ) : (
        <Input ref={ref as Ref<HTMLInputElement>} {...comunes} />
      )}

      {botones.length > 0 && (
        <div className="mt-1.5 flex flex-wrap gap-1.5">
          {botones.map((texto) => (
            <button
              key={texto}
              type="button"
              onClick={() => rapido(texto)}
              className="rounded-full border border-slate-200 bg-white px-2.5 py-0.5 text-xs font-medium text-slate-600 transition hover:border-brand-300 hover:bg-brand-50 hover:text-brand-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:border-brand-500/40 dark:hover:bg-brand-500/10 dark:hover:text-brand-200"
            >
              {texto.replace(/:$/, '…')}
            </button>
          ))}
        </div>
      )}

      {visible && (
        <ul
          role="listbox"
          className="absolute left-0 z-30 mt-1 max-h-64 w-full min-w-[14rem] overflow-y-auto rounded-xl border border-slate-200 bg-white p-1 shadow-xl dark:border-slate-700 dark:bg-slate-900"
        >
          {items.map((s, i) => (
            <li key={s.texto} role="option" aria-selected={i === activo}>
              <button
                type="button"
                tabIndex={-1}
                // mousedown + preventDefault: no se pierde el foco del campo
                onMouseDown={(event) => {
                  event.preventDefault();
                  elegir(s.texto);
                }}
                onMouseEnter={() => setActivo(i)}
                className={cx(
                  'flex w-full items-center gap-2 rounded-lg px-3 py-1.5 text-left text-sm text-slate-700 dark:text-slate-200',
                  i === activo || (activo < 0 && i === 0 && tramo.consulta) ? 'bg-brand-50 dark:bg-slate-800' : 'hover:bg-slate-50 dark:hover:bg-slate-800'
                )}
              >
                <span className="min-w-0 flex-1">{s.texto.replace(/:$/, '…')}</span>
                {s.veces > 0 && (
                  <span className="shrink-0 text-[11px] text-slate-400" title={`Lo escribiste ${s.veces} ${s.veces === 1 ? 'vez' : 'veces'}`}>
                    ×{s.veces}
                  </span>
                )}
              </button>
            </li>
          ))}
          <li className="flex items-center gap-1 px-3 pb-1 pt-1.5 text-[11px] text-slate-400" aria-hidden>
            <Sparkles className="h-3 w-3" /> Tab completa · ↑↓ elige · aprende de lo que guardas
          </li>
        </ul>
      )}
    </div>
  );
}
