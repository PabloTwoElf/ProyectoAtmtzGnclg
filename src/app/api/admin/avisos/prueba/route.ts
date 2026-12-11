import { sendAviso } from '@/server/avisos';
import { badRequest } from '@/server/errors';
import { rateLimit, staffRoute } from '@/server/http';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

/** Aviso de prueba a los dispositivos de la persona. */
export const POST = staffRoute(async ({ repo, staff }) => {
  if (!rateLimit(`aviso-prueba:${staff.id}`, 10, 10 * 60 * 1000)) throw badRequest('Espera unos minutos antes de otra prueba.');
  const result = await sendAviso(
    repo,
    { title: 'Avisos activados ✓', body: 'Así te llegará cada cita nueva que reserven desde la web.', url: '/admin/agenda', tag: 'prueba' },
    staff.id
  );
  if (!result.sent) throw badRequest('No llegó a ningún dispositivo. Desactiva y vuelve a activar los avisos aquí.');
  return result;
});
