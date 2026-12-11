'use client';

/**
 * Cambiar la contraseña propia.
 * Con `forced` (entró con una contraseña temporal) no se puede cerrar ni pide la actual.
 */
import { useState, type FormEvent } from 'react';
import { Eye, EyeOff, KeyRound, LogOut } from 'lucide-react';
import { PASSWORD_MIN, passwordProblem } from '@/lib/auth/roles';
import { api, fieldErrors } from './api';
import { Button, Field, Input, Modal, Notice, useToast } from './ui';

async function salir() {
  await fetch('/api/admin/auth/logout', { method: 'POST', credentials: 'same-origin' }).catch(() => undefined);
  window.location.href = '/admin/login';
}

function fuerza(password: string): { label: string; bar: string; width: string } | null {
  if (!password) return null;
  let score = 0;
  if (password.length >= PASSWORD_MIN) score++;
  if (password.length >= 14) score++;
  if (/[a-zA-ZÀ-ÿ]/.test(password) && /\d/.test(password)) score++;
  if (/[^a-zA-Z0-9À-ÿ]/.test(password) || /[A-Z]/.test(password)) score++;
  if (passwordProblem(password)) return { label: 'Todavía no sirve', bar: 'bg-red-500', width: '25%' };
  if (score <= 2) return { label: 'Aceptable', bar: 'bg-amber-500', width: '55%' };
  if (score === 3) return { label: 'Buena', bar: 'bg-sea-500', width: '80%' };
  return { label: 'Muy buena', bar: 'bg-emerald-600', width: '100%' };
}

export function CambiarClaveModal({
  open,
  forced = false,
  onClose,
  onDone,
}: {
  open: boolean;
  forced?: boolean;
  onClose: () => void;
  onDone: () => void;
}) {
  const toast = useToast();
  const [actual, setActual] = useState('');
  const [nueva, setNueva] = useState('');
  const [repetir, setRepetir] = useState('');
  const [show, setShow] = useState(false);
  const [saving, setSaving] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [general, setGeneral] = useState('');

  const reset = () => {
    setActual('');
    setNueva('');
    setRepetir('');
    setShow(false);
    setErrors({});
    setGeneral('');
  };

  const close = () => {
    reset();
    onClose();
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const found: Record<string, string> = {};
    if (!forced && !actual) found.actual = 'Escribe tu contraseña actual.';
    const problem = passwordProblem(nueva);
    if (problem) found.nueva = problem;
    else if (repetir !== nueva) found.repetir = 'No coincide con la nueva contraseña.';
    setErrors(found);
    setGeneral('');
    if (Object.keys(found).length) return;

    setSaving(true);
    try {
      await api('/api/admin/cuenta/clave', { body: { actual: forced ? '' : actual, nueva } });
      toast(forced ? 'Listo: ya tienes tu propia contraseña.' : 'Listo: tu contraseña cambió.');
      reset();
      onDone();
    } catch (error) {
      const byField = fieldErrors(error);
      if (Object.keys(byField).length) setErrors(byField);
      else setGeneral(error instanceof Error ? error.message : 'No se pudo cambiar la contraseña.');
    } finally {
      setSaving(false);
    }
  };

  const meter = fuerza(nueva);
  const type = show ? 'text' : 'password';

  return (
    <Modal
      open={open}
      onClose={close}
      dismissible={!forced}
      size="sm"
      title={forced ? 'Crea tu contraseña' : 'Cambiar contraseña'}
      subtitle={
        forced
          ? 'Entraste con una contraseña temporal. Elige una propia para seguir.'
          : 'Al guardarla se cierra tu sesión en los demás dispositivos.'
      }
      footer={
        <>
          {forced ? (
            <Button variant="ghost" icon={LogOut} onClick={salir}>
              Salir
            </Button>
          ) : (
            <Button variant="ghost" onClick={close}>
              Cancelar
            </Button>
          )}
          <Button type="submit" form="cambiar-clave" icon={KeyRound} loading={saving}>
            Guardar contraseña
          </Button>
        </>
      }
    >
      <form id="cambiar-clave" onSubmit={submit} className="space-y-4" noValidate>
        {general && <Notice tone="error">{general}</Notice>}
        {!forced && (
          <Field label="Contraseña actual" error={errors.actual} required>
            <Input type={type} value={actual} onChange={(e) => setActual(e.target.value)} autoComplete="current-password" />
          </Field>
        )}
        <Field
          label="Nueva contraseña"
          error={errors.nueva}
          hint={`Al menos ${PASSWORD_MIN} caracteres, con letras y números.`}
          required
        >
          <div className="relative">
            <Input
              type={type}
              value={nueva}
              onChange={(e) => setNueva(e.target.value)}
              autoComplete="new-password"
              className="pr-10"
            />
            <button
              type="button"
              onClick={() => setShow((v) => !v)}
              className="absolute right-2 top-1/2 -translate-y-1/2 rounded-md p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
              aria-label={show ? 'Ocultar contraseñas' : 'Mostrar contraseñas'}
            >
              {show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>
        </Field>
        {meter && (
          <div className="-mt-2 flex items-center gap-2" aria-live="polite">
            <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
              <div className={`h-full rounded-full transition-all ${meter.bar}`} style={{ width: meter.width }} />
            </div>
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">{meter.label}</span>
          </div>
        )}
        <Field label="Repite la nueva contraseña" error={errors.repetir} required>
          <Input type={type} value={repetir} onChange={(e) => setRepetir(e.target.value)} autoComplete="new-password" />
        </Field>
      </form>
    </Modal>
  );
}
