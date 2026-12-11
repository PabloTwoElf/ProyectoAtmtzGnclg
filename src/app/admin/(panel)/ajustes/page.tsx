'use client';

/**
 * Ajustes: Google Calendar del consultorio (doctor y administrador) y avisos al instante en este dispositivo (todos).
 */
import { useCallback, useEffect, useState } from 'react';
import {
  BellOff,
  BellRing,
  CalendarCheck,
  CalendarSync,
  ExternalLink,
  RefreshCw,
  Send,
  Smartphone,
  Unplug,
} from 'lucide-react';
import { ApiError, api, useApi } from '@/components/admin/api';
import { useSesion } from '@/components/admin/sesion';
import { Badge, Button, Card, LoadingBlock, Modal, Notice, PageHeader, Select, Switch, buttonClass, useToast } from '@/components/admin/ui';
import { DEFAULT_REMINDER, REMINDER_OPTIONS, reminderLabel, type GoogleCalendarStatus } from '@/lib/integraciones';
import { formatDateTime } from '@/lib/medical/format';

const GOOGLE_RESULT: Record<string, { text: string; tone: 'success' | 'error' }> = {
  ok: { text: 'Google Calendar conectado. Las citas ya se están enviando.', tone: 'success' },
  cancelado: { text: 'Cancelaste el permiso en Google. Puedes intentarlo de nuevo.', tone: 'error' },
  caducado: { text: 'La conexión tardó demasiado. Vuelve a pulsar «Conectar con Google».', tone: 'error' },
  'sin-permiso': { text: 'Falta marcar el permiso del calendario en la pantalla de Google. Vuelve a conectar y marca la casilla.', tone: 'error' },
  'sin-credencial': { text: 'Falta la credencial de Google en el servidor (npm run google).', tone: 'error' },
  error: { text: 'Google no aceptó la conexión. Vuelve a intentarlo en un momento.', tone: 'error' },
};

export default function AjustesPage() {
  const { puede } = useSesion();
  const toast = useToast();

  // Resultado de la vuelta de Google (?google=ok|error…): se muestra una vez y se limpia la dirección
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const result = params.get('google');
    if (!result) return;
    const message = GOOGLE_RESULT[result] ?? GOOGLE_RESULT.error;
    toast(message.text, message.tone);
    window.history.replaceState(null, '', window.location.pathname);
  }, [toast]);

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <PageHeader title="Ajustes" subtitle="Google Calendar y avisos de citas nuevas." />
      {puede('google') && <GoogleCalendarCard />}
      <AvisosCard />
    </div>
  );
}

// ---------------------------------------------------------------------------
// Google Calendar
// ---------------------------------------------------------------------------

function GoogleCalendarCard() {
  const toast = useToast();
  const { data, error, loading, setData } = useApi<{ google: GoogleCalendarStatus }>('/api/admin/google');
  const [busy, setBusy] = useState<string | null>(null);
  const [confirmDisconnect, setConfirmDisconnect] = useState(false);
  const google = data?.google;

  const run = async (key: string, action: () => Promise<{ google: GoogleCalendarStatus } & Record<string, any>>, done?: (r: any) => string) => {
    setBusy(key);
    try {
      const result = await action();
      setData({ google: result.google });
      if (done) toast(done(result));
    } catch (err) {
      toast(err instanceof Error ? err.message : 'No se pudo guardar.', 'error');
    } finally {
      setBusy(null);
    }
  };

  const sync = () =>
    run(
      'sync',
      () => api('/api/admin/google/sincronizar', { method: 'POST', body: {} }),
      ({ result }) =>
        result.failed
          ? `Enviadas ${result.upserted + result.removed} de ${result.total} citas. ${result.error ?? ''}`
          : `Listo: ${result.upserted} citas al día en Google Calendar.`
    );

  const savePrefs = (prefs: { reminderMinutes?: number | null; blockBusy?: boolean }, then?: () => void) =>
    run('prefs', () => api('/api/admin/google', { method: 'PATCH', body: prefs }), () => 'Guardado').then(then);

  return (
    <Card
      title={
        <span className="inline-flex items-center gap-2">
          <CalendarSync className="h-4 w-4 text-brand-600 dark:text-brand-300" aria-hidden /> Google Calendar
        </span>
      }
      subtitle="Cada cita del panel y de la web aparece sola en el calendario del doctor."
      actions={google?.connected ? <Badge tone="green" icon={CalendarCheck}>Conectado</Badge> : null}
    >
      {loading && <LoadingBlock />}
      {error && <Notice tone="error">{error}</Notice>}
      {google && !google.configured && (
        <Notice tone="warning">
          <p className="font-semibold">Falta la credencial de Google en el servidor.</p>
          <p className="mt-1">
            En la PC del proyecto ejecuta <code className="rounded bg-black/5 px-1">npm run google</code> y pega el Client ID y el Client
            Secret cuando los pida. La credencial debe tener autorizada esta dirección de redireccionamiento:
          </p>
          <code className="mt-2 block break-all rounded-lg bg-black/5 px-2 py-1.5 text-xs dark:bg-white/10">{google.redirectUri}</code>
        </Notice>
      )}

      {google?.configured && !google.connected && (
        <div className="space-y-4">
          <ul className="space-y-1.5 text-sm text-slate-600 dark:text-slate-300">
            <li>• Las citas nuevas, confirmadas o atendidas se crean y actualizan solas; las canceladas se borran.</li>
            <li>• Recordatorio en el celular antes de cada cita.</li>
            <li>• Lo que tengas ocupado en tu Google Calendar no se ofrece en la reserva web.</li>
          </ul>
          <a href="/api/admin/google/conectar" className={buttonClass('primary')}>
            <ExternalLink className="h-4 w-4" aria-hidden /> Conectar con Google
          </a>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Entra con la cuenta de Google del calendario del doctor. Si Google muestra «Google no ha verificado esta app», pulsa
            «Configuración avanzada» y luego «Ir a…»: la app es del propio consultorio.
          </p>
        </div>
      )}

      {google?.configured && google.connected && (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 text-sm">
            <div>
              <p className="font-medium text-slate-800 dark:text-slate-100">{google.email ?? 'Cuenta de Google'}</p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {google.lastSyncAt ? `Última sincronización completa: ${formatDateTime(google.lastSyncAt)}` : 'Conectado'}
                {google.connectedBy ? ` · conectado por ${google.connectedBy}` : ''}
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" size="sm" icon={RefreshCw} loading={busy === 'sync'} onClick={sync}>
                Sincronizar ahora
              </Button>
              <Button variant="ghost" size="sm" icon={Unplug} onClick={() => setConfirmDisconnect(true)}>
                Desconectar
              </Button>
            </div>
          </div>

          {google.lastError && (
            <Notice tone="error">
              <p className="font-semibold">El último envío a Google falló</p>
              <p className="mt-0.5">{google.lastError}</p>
              {/reconecta|vuelve a conectar/i.test(google.lastError) && (
                <a href="/api/admin/google/conectar" className={buttonClass('primary', 'sm', 'mt-2')}>
                  Volver a conectar
                </a>
              )}
            </Notice>
          )}

          <div className="space-y-4 border-t border-slate-100 pt-4 dark:border-slate-800">
            <Switch
              label="Recordatorio antes de cada cita"
              hint="Google Calendar te avisa en el celular y en la computadora."
              checked={google.reminderMinutes !== null}
              disabled={busy !== null}
              onChange={(on) => savePrefs({ reminderMinutes: on ? DEFAULT_REMINDER : null }, sync)}
            />
            {google.reminderMinutes !== null && (
              <Select
                aria-label="Anticipación del recordatorio"
                className="max-w-xs"
                value={google.reminderMinutes}
                disabled={busy !== null}
                onChange={(e) => savePrefs({ reminderMinutes: Number(e.target.value) }, sync)}
              >
                {Array.from(new Set([...REMINDER_OPTIONS, google.reminderMinutes])).sort((a, b) => a - b).map((minutes) => (
                  <option key={minutes} value={minutes}>
                    {reminderLabel(minutes)}
                  </option>
                ))}
              </Select>
            )}
            <Switch
              label="No ofrecer en la web las horas ocupadas en mi Google Calendar"
              hint="Tus eventos personales (marcados como «Ocupado») bloquean esos horarios en la reserva en línea. En el panel solo avisa."
              checked={google.blockBusy}
              disabled={busy !== null}
              onChange={(on) => savePrefs({ blockBusy: on })}
            />
          </div>
        </div>
      )}

      <Modal
        open={confirmDisconnect}
        onClose={() => setConfirmDisconnect(false)}
        title="¿Desconectar Google Calendar?"
        footer={
          <>
            <Button variant="ghost" onClick={() => setConfirmDisconnect(false)}>
              Cancelar
            </Button>
            <Button
              variant="danger"
              loading={busy === 'disconnect'}
              onClick={() =>
                run('disconnect', () => api('/api/admin/google', { method: 'DELETE' }), () => 'Google Calendar desconectado').then(() =>
                  setConfirmDisconnect(false)
                )
              }
            >
              Desconectar
            </Button>
          </>
        }
      >
        <p className="text-sm text-slate-600 dark:text-slate-300">
          Las citas nuevas dejarán de llegar al calendario. Los eventos que ya se crearon se quedan en Google Calendar.
        </p>
      </Modal>
    </Card>
  );
}

// ---------------------------------------------------------------------------
// Avisos al instante (Web Push) en este dispositivo
// ---------------------------------------------------------------------------

type Soporte = 'cargando' | 'si' | 'no' | 'ios-instalar';

function soportePush(): Soporte {
  if (typeof window === 'undefined') return 'cargando';
  const ios = /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const standalone = window.matchMedia('(display-mode: standalone)').matches || (navigator as any).standalone === true;
  if (ios && !standalone) return 'ios-instalar';
  return 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window ? 'si' : 'no';
}

function nombreDispositivo(): string {
  const ua = navigator.userAgent;
  const browser = /edg\//i.test(ua) ? 'Edge' : /chrome|crios/i.test(ua) ? 'Chrome' : /firefox|fxios/i.test(ua) ? 'Firefox' : /safari/i.test(ua) ? 'Safari' : 'Navegador';
  const os = /iphone/i.test(ua)
    ? 'iPhone'
    : /ipad/i.test(ua)
      ? 'iPad'
      : /android/i.test(ua)
        ? 'Android'
        : /windows/i.test(ua)
          ? 'Windows'
          : /mac os/i.test(ua)
            ? 'Mac'
            : /linux/i.test(ua)
              ? 'Linux'
              : 'otro equipo';
  return `${browser} en ${os}`;
}

function claveBytes(base64url: string): Uint8Array<ArrayBuffer> {
  const padded = (base64url + '='.repeat((4 - (base64url.length % 4)) % 4)).replace(/-/g, '+').replace(/_/g, '/');
  const raw = atob(padded);
  const bytes = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
  return bytes;
}

function mismaClave(subscription: PushSubscription, publicKey: string): boolean {
  const current = subscription.options?.applicationServerKey;
  if (!current) return true; // el navegador no la expone: se asume la misma
  const a = new Uint8Array(current);
  const b = claveBytes(publicKey);
  return a.length === b.length && a.every((value, i) => value === b[i]);
}

async function registro(): Promise<ServiceWorkerRegistration> {
  await navigator.serviceWorker.register('/sw-avisos.js', { scope: '/admin/' });
  return navigator.serviceWorker.ready;
}

function guardar(subscription: PushSubscription) {
  const json = subscription.toJSON();
  return api('/api/admin/avisos', {
    method: 'POST',
    body: { endpoint: json.endpoint, keys: json.keys, device: nombreDispositivo() },
  });
}

function AvisosCard() {
  const toast = useToast();
  const [soporte, setSoporte] = useState<Soporte>('cargando');
  const [permiso, setPermiso] = useState<NotificationPermission>('default');
  const [activo, setActivo] = useState(false);
  const [dispositivos, setDispositivos] = useState(0);
  const [busy, setBusy] = useState<'on' | 'off' | 'test' | null>(null);
  const [error, setError] = useState('');

  const revisar = useCallback(async () => {
    const s = soportePush();
    setSoporte(s);
    if (s !== 'si') return;
    setPermiso(Notification.permission);
    try {
      const { publicKey, devices } = await api<{ publicKey: string; devices: Array<{ endpoint: string }> }>('/api/admin/avisos');
      setDispositivos(devices.length);
      const reg = await navigator.serviceWorker.getRegistration('/admin/');
      let sub = reg ? await reg.pushManager.getSubscription() : null;
      // La clave del servidor cambió: la suscripción vieja ya no recibe nada, se renueva sola
      if (sub && !mismaClave(sub, publicKey)) {
        await sub.unsubscribe();
        sub = Notification.permission === 'granted' && reg ? await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: claveBytes(publicKey) }) : null;
      }
      // Activo en el navegador pero el servidor no lo tiene (otra cuenta en este equipo, o se limpió): se vuelve a guardar
      if (sub && !devices.some((d) => d.endpoint === sub!.endpoint)) {
        await guardar(sub);
        setDispositivos(devices.length + 1);
      }
      setActivo(Boolean(sub));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '');
    }
  }, []);

  useEffect(() => {
    revisar();
  }, [revisar]);

  const activar = async () => {
    setBusy('on');
    setError('');
    try {
      const result = await Notification.requestPermission();
      setPermiso(result);
      if (result !== 'granted') return;
      const { publicKey } = await api<{ publicKey: string }>('/api/admin/avisos');
      const reg = await registro();
      const sub =
        (await reg.pushManager.getSubscription()) ??
        (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: claveBytes(publicKey) }));
      await guardar(sub);
      setActivo(true);
      toast('Avisos activados en este dispositivo');
      await revisar();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudieron activar los avisos.');
    } finally {
      setBusy(null);
    }
  };

  const desactivar = async () => {
    setBusy('off');
    setError('');
    try {
      const reg = await navigator.serviceWorker.getRegistration('/admin/');
      const sub = reg ? await reg.pushManager.getSubscription() : null;
      if (sub) {
        await api('/api/admin/avisos', { method: 'DELETE', body: { endpoint: sub.endpoint } }).catch(() => undefined);
        await sub.unsubscribe();
      }
      setActivo(false);
      toast('Avisos desactivados en este dispositivo');
      await revisar();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudieron desactivar los avisos.');
    } finally {
      setBusy(null);
    }
  };

  const probar = async () => {
    setBusy('test');
    try {
      await api('/api/admin/avisos/prueba', { method: 'POST', body: {} });
      toast('Aviso de prueba enviado: debería aparecer en unos segundos');
    } catch (err) {
      toast(err instanceof Error ? err.message : 'No se pudo enviar.', 'error');
    } finally {
      setBusy(null);
    }
  };

  return (
    <Card
      title={
        <span className="inline-flex items-center gap-2">
          <BellRing className="h-4 w-4 text-brand-600 dark:text-brand-300" aria-hidden /> Avisos de citas nuevas
        </span>
      }
      subtitle="Un aviso al instante en este dispositivo cada vez que una paciente reserva desde la web."
      actions={activo ? <Badge tone="green" icon={BellRing}>Activos aquí</Badge> : null}
    >
      {soporte === 'cargando' && <LoadingBlock />}
      {soporte === 'no' && <Notice tone="warning">Este navegador no admite avisos. Usa Chrome, Edge, Firefox o Safari actualizados.</Notice>}
      {soporte === 'ios-instalar' && (
        <Notice tone="info">
          <p className="font-semibold">En iPhone y iPad hay un paso previo</p>
          <p className="mt-1">
            En Safari toca <strong>Compartir</strong> → <strong>Añadir a pantalla de inicio</strong>. Luego abre el panel desde ese ícono, entra
            a Ajustes y activa los avisos aquí.
          </p>
        </Notice>
      )}
      {soporte === 'si' && (
        <div className="space-y-4">
          <Switch
            label="Recibir avisos en este dispositivo"
            hint={
              permiso === 'denied'
                ? 'El navegador tiene bloqueados los avisos de este sitio: permítelos desde el candado de la barra de direcciones y vuelve a intentarlo.'
                : 'Puedes activarlos en tu celular y en la computadora del consultorio; cada uno se enciende o apaga aquí.'
            }
            checked={activo}
            disabled={busy !== null || (permiso === 'denied' && !activo)}
            onChange={(on) => (on ? activar() : desactivar())}
          />
          {error && <Notice tone="error">{error}</Notice>}
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4 text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
            <span className="inline-flex items-center gap-1.5">
              {activo ? <Smartphone className="h-3.5 w-3.5" aria-hidden /> : <BellOff className="h-3.5 w-3.5" aria-hidden />}
              {dispositivos === 0
                ? 'Aún no tienes avisos activos en ningún dispositivo.'
                : dispositivos === 1
                  ? 'Tienes avisos activos en 1 dispositivo.'
                  : `Tienes avisos activos en ${dispositivos} dispositivos.`}
            </span>
            {activo && (
              <Button variant="outline" size="sm" icon={Send} loading={busy === 'test'} onClick={probar}>
                Enviar aviso de prueba
              </Button>
            )}
          </div>
        </div>
      )}
    </Card>
  );
}
