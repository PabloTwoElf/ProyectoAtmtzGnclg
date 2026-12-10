'use client';

/**
 * Abre la reserva en una ventana sobre la página actual cuando la visita toca cualquier enlace a /reservar
 * (botones "Reservar cita" del menú, la portada, servicios…). Si JavaScript no carga, el enlace
 * sigue llevando a la página /reservar de siempre.
 */
import { useEffect, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import { usePathname } from 'next/navigation';
import { Loader2, X } from 'lucide-react';

const BookingFlow = dynamic(() => import('./BookingFlow').then((m) => m.BookingFlow), {
  ssr: false,
  loading: () => (
    <div className="flex items-center justify-center gap-3 p-12 text-gray-500">
      <Loader2 className="h-5 w-5 animate-spin" /> Cargando horarios…
    </div>
  ),
});

function isBookingLink(event: MouseEvent): boolean {
  if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return false;
  const link = event.target instanceof Element ? event.target.closest('a') : null;
  if (!link || (link.target && link.target !== '_self')) return false;
  const href = link.getAttribute('href') ?? '';
  return href === '/reservar' || href.startsWith('/reservar?') || href.startsWith('/reservar#');
}

export function BookingModalHost() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [session, setSession] = useState(0);
  const panel = useRef<HTMLDivElement>(null);
  const enabled = !pathname.startsWith('/admin') && pathname !== '/reservar';

  useEffect(() => {
    if (!enabled) return;
    // Fase de captura: se adelanta a la navegación de los enlaces; la analítica igual registra el clic
    const onClick = (event: MouseEvent) => {
      if (!isBookingLink(event)) return;
      event.preventDefault();
      setSession((n) => n + 1);
      setOpen(true);
    };
    document.addEventListener('click', onClick, true);
    return () => document.removeEventListener('click', onClick, true);
  }, [enabled]);

  useEffect(() => {
    if (!open) return;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (event: KeyboardEvent) => event.key === 'Escape' && setOpen(false);
    document.addEventListener('keydown', onKey);
    requestAnimationFrame(() => panel.current?.focus());
    return () => {
      document.body.style.overflow = overflow;
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  if (!enabled || !open) return null;

  return (
    <div
      className="fixed inset-0 z-[80] flex items-end justify-center bg-gray-900/60 backdrop-blur-sm sm:items-center sm:p-4"
      onMouseDown={(event) => event.target === event.currentTarget && setOpen(false)}
    >
      <div
        ref={panel}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-label="Reservar cita"
        className="relative max-h-[94vh] w-full overflow-y-auto rounded-t-[2rem] bg-gradient-to-br from-[#FFFCF9] to-[#F3E5F5] p-4 shadow-2xl outline-none sm:max-w-3xl sm:rounded-[2rem] sm:p-7"
      >
        <button
          type="button"
          onClick={() => setOpen(false)}
          className="absolute right-4 top-4 z-10 rounded-full bg-white/80 p-2 text-gray-500 shadow-sm hover:bg-white hover:text-gray-800"
          aria-label="Cerrar"
        >
          <X className="h-5 w-5" />
        </button>
        <BookingFlow key={session} variant="modal" onClose={() => setOpen(false)} />
      </div>
    </div>
  );
}
