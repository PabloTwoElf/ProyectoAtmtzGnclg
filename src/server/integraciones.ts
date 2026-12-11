/**
 * Lo que pasa después de crear o cambiar una cita: se lleva a Google Calendar y, si llegó desde la web,
 * se avisa al equipo. Nunca frena ni rompe la respuesta: como mucho espera unos segundos.
 */
import type { AgendaItem } from '@/lib/medical/types';
import type { Repository } from './db';
import { avisoNuevaReserva, sendAviso } from './avisos';
import { syncAppointment } from './google/calendar';

const MAX_WAIT_MS = 6000;

export async function alCambiarCita(repo: Repository, appointment: AgendaItem, { avisar = false } = {}): Promise<void> {
  const tasks: Array<Promise<unknown>> = [syncAppointment(repo, appointment)];
  if (avisar) tasks.push(sendAviso(repo, avisoNuevaReserva(appointment)));
  let timer: ReturnType<typeof setTimeout> | undefined;
  await Promise.race([
    Promise.allSettled(tasks),
    new Promise((resolve) => {
      timer = setTimeout(resolve, MAX_WAIT_MS);
    }),
  ]);
  clearTimeout(timer);
}
