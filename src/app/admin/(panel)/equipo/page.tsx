'use client';

/**
 * Equipo: quién puede entrar al panel y con qué rol (solo administradores).
 * Dar acceso crea la cuenta con una contraseña temporal que se muestra una sola vez;
 * al entrar, el panel le pide a la persona crear la suya.
 */
import { useState, type FormEvent } from 'react';
import { Check, Copy, KeyRound, ShieldCheck, UserCheck, UserPlus, UserX } from 'lucide-react';
import { api, fieldErrors, useApi } from '@/components/admin/api';
import { useSesion } from '@/components/admin/sesion';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  Field,
  Input,
  LoadingBlock,
  Modal,
  Notice,
  PageHeader,
  Select,
  cx,
  useToast,
  type Tone,
} from '@/components/admin/ui';
import { ROLE_DESCRIPTION, ROLE_LABEL, STAFF_ROLES, type StaffRole } from '@/lib/auth/roles';
import { formatDateTime, initials } from '@/lib/medical/format';
import type { StaffMember } from '@/lib/medical/types';

interface Resultado {
  member: StaffMember;
  password?: string;
}

interface Credencial {
  member: StaffMember;
  password: string;
  nueva: boolean;
}

interface Confirmacion {
  title: string;
  text: string;
  action: string;
  danger?: boolean;
  run: () => Promise<void>;
}

const ROLE_TONE: Record<StaffRole, Tone> = { admin: 'purple', doctor: 'teal', asistente: 'blue' };

export default function EquipoPage() {
  const { user: me } = useSesion();
  const toast = useToast();
  const { data, error, loading, setData } = useApi<{ staff: StaffMember[] }>('/api/admin/equipo');
  const [nuevo, setNuevo] = useState(false);
  const [credencial, setCredencial] = useState<Credencial | null>(null);
  const [confirmar, setConfirmar] = useState<Confirmacion | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const staff = data?.staff ?? [];
  const activos = staff.filter((s) => s.active);

  const replace = (member: StaffMember) =>
    setData((current) => (current ? { staff: current.staff.map((s) => (s.id === member.id ? member : s)) } : current));

  const patch = async (member: StaffMember, body: Record<string, unknown>, done: string) => {
    setBusy(member.id);
    try {
      const result = await api<Resultado>(`/api/admin/equipo/${member.id}`, { method: 'PATCH', body });
      replace(result.member);
      if (result.password) setCredencial({ member: result.member, password: result.password, nueva: false });
      else toast(done);
    } catch (err) {
      toast(err instanceof Error ? err.message : 'No se pudo guardar.', 'error');
    } finally {
      setBusy(null);
    }
  };

  return (
    <>
      <PageHeader
        title="Equipo"
        subtitle="Quién puede entrar al panel y qué ve cada persona."
        actions={
          <Button icon={UserPlus} onClick={() => setNuevo(true)}>
            Dar acceso
          </Button>
        }
      />

      <div className="mb-5 grid gap-3 sm:grid-cols-3">
        {STAFF_ROLES.map((role) => (
          <div key={role} className="rounded-2xl border border-slate-200/80 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center justify-between gap-2">
              <Badge tone={ROLE_TONE[role]}>{ROLE_LABEL[role]}</Badge>
              <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                {activos.filter((s) => s.role === role).length} con acceso
              </span>
            </div>
            <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">{ROLE_DESCRIPTION[role]}</p>
          </div>
        ))}
      </div>

      <Card padded={false}>
        {loading && !data ? (
          <LoadingBlock />
        ) : error ? (
          <div className="p-4">
            <Notice tone="error">{error}</Notice>
          </div>
        ) : staff.length === 0 ? (
          <EmptyState icon={ShieldCheck} title="Todavía no hay cuentas" />
        ) : (
          <ul className="divide-y divide-slate-100 dark:divide-slate-800">
            {staff.map((m) => {
              const isMe = m.email === me?.email;
              return (
                <li key={m.id} className={cx('flex flex-col gap-3 px-4 py-4 sm:px-5 md:flex-row md:items-center', !m.active && 'opacity-70')}>
                  <div className="flex min-w-0 flex-1 items-center gap-3">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-sea-500 to-brand-600 text-xs font-bold text-white">
                      {initials(m.name)}
                    </span>
                    <div className="min-w-0">
                      <p className="flex flex-wrap items-center gap-2 font-semibold text-slate-900 dark:text-slate-100">
                        {m.name}
                        {isMe && <Badge tone="purple">Tú</Badge>}
                        {!m.active && <Badge tone="red">Sin acceso</Badge>}
                        {m.active && m.mustChangePassword && <Badge tone="amber">Contraseña temporal</Badge>}
                      </p>
                      <p className="truncate text-sm text-slate-500 dark:text-slate-400">{m.email}</p>
                      <p className="text-xs text-slate-400 dark:text-slate-500">
                        {m.lastLoginAt ? `Último ingreso: ${formatDateTime(m.lastLoginAt)}` : 'Todavía no ha entrado'}
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Select
                      aria-label={`Rol de ${m.name}`}
                      value={m.role}
                      disabled={isMe || busy === m.id}
                      title={isMe ? 'Tu propio rol solo lo cambia otro administrador' : undefined}
                      onChange={(e) => {
                        const role = e.target.value as StaffRole;
                        patch(m, { role }, `${m.name} ahora es ${ROLE_LABEL[role]}.`);
                      }}
                      className="w-40"
                    >
                      {STAFF_ROLES.map((role) => (
                        <option key={role} value={role}>
                          {ROLE_LABEL[role]}
                        </option>
                      ))}
                    </Select>
                    {!isMe && m.active && (
                      <Button
                        variant="outline"
                        size="sm"
                        icon={KeyRound}
                        disabled={busy === m.id}
                        onClick={() =>
                          setConfirmar({
                            title: 'Nueva contraseña temporal',
                            text: `La contraseña actual de ${m.name} dejará de servir y se cerrará su sesión. Te mostraré una temporal para enviársela.`,
                            action: 'Generar contraseña',
                            run: () => patch(m, { resetPassword: true }, ''),
                          })
                        }
                      >
                        Nueva contraseña
                      </Button>
                    )}
                    {!isMe &&
                      (m.active ? (
                        <Button
                          variant="ghost"
                          size="sm"
                          icon={UserX}
                          disabled={busy === m.id}
                          className="text-red-600 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-500/10"
                          onClick={() =>
                            setConfirmar({
                              title: `Quitar el acceso a ${m.name}`,
                              text: 'No podrá volver a entrar al panel y su sesión se cerrará. No se borra nada: puedes devolverle el acceso cuando quieras.',
                              action: 'Quitar acceso',
                              danger: true,
                              run: () => patch(m, { active: false }, `${m.name} ya no puede entrar.`),
                            })
                          }
                        >
                          Quitar acceso
                        </Button>
                      ) : (
                        <Button
                          variant="outline"
                          size="sm"
                          icon={UserCheck}
                          disabled={busy === m.id}
                          onClick={() => patch(m, { active: true }, `${m.name} puede volver a entrar.`)}
                        >
                          Devolver acceso
                        </Button>
                      ))}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </Card>

      <NuevoMiembro
        open={nuevo}
        onClose={() => setNuevo(false)}
        onCreated={(result) => {
          setNuevo(false);
          setData((current) => (current ? { staff: [...current.staff, result.member] } : current));
          if (result.password) setCredencial({ member: result.member, password: result.password, nueva: true });
        }}
      />
      <CredencialModal credencial={credencial} onClose={() => setCredencial(null)} />
      <ConfirmModal confirmacion={confirmar} onClose={() => setConfirmar(null)} />
    </>
  );
}

function NuevoMiembro({ open, onClose, onCreated }: { open: boolean; onClose: () => void; onCreated: (result: Resultado) => void }) {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<StaffRole>('doctor');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [general, setGeneral] = useState('');
  const [saving, setSaving] = useState(false);

  const close = () => {
    setName('');
    setEmail('');
    setRole('doctor');
    setErrors({});
    setGeneral('');
    onClose();
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const found: Record<string, string> = {};
    if (name.trim().length < 2) found.name = 'Escribe el nombre';
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) found.email = 'Escribe un correo válido';
    setErrors(found);
    setGeneral('');
    if (Object.keys(found).length) return;
    setSaving(true);
    try {
      const result = await api<Resultado>('/api/admin/equipo', { body: { name, email, role } });
      setName('');
      setEmail('');
      setRole('doctor');
      onCreated(result);
    } catch (error) {
      const byField = fieldErrors(error);
      if (Object.keys(byField).length) setErrors(byField);
      else setGeneral(error instanceof Error ? error.message : 'No se pudo crear la cuenta.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={close}
      title="Dar acceso a una persona"
      subtitle="Se crea su cuenta con una contraseña temporal; al entrar, el panel le pide crear la suya."
      footer={
        <>
          <Button variant="ghost" onClick={close}>
            Cancelar
          </Button>
          <Button type="submit" form="nuevo-miembro" icon={UserPlus} loading={saving}>
            Crear cuenta
          </Button>
        </>
      }
    >
      <form id="nuevo-miembro" onSubmit={submit} className="space-y-4" noValidate>
        {general && <Notice tone="error">{general}</Notice>}
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Nombre" error={errors.name} required>
            <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Ej.: Dr. Álex Criollo" autoComplete="off" />
          </Field>
          <Field label="Correo" error={errors.email} hint="Con este correo entrará al panel." required>
            <Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="correo@ejemplo.com" autoComplete="off" />
          </Field>
        </div>
        <fieldset>
          <legend className="mb-1.5 text-sm font-medium text-slate-700 dark:text-slate-300">Rol</legend>
          <div className="grid gap-2">
            {STAFF_ROLES.map((option) => (
              <label
                key={option}
                className={cx(
                  'flex cursor-pointer items-start gap-3 rounded-xl border p-3 transition',
                  role === option
                    ? 'border-brand-500 bg-brand-50 dark:border-brand-400 dark:bg-brand-500/10'
                    : 'border-slate-200 hover:border-slate-300 dark:border-slate-700 dark:hover:border-slate-600'
                )}
              >
                <input
                  type="radio"
                  name="rol"
                  value={option}
                  checked={role === option}
                  onChange={() => setRole(option)}
                  className="mt-1 accent-brand-600"
                />
                <span>
                  <span className="block text-sm font-semibold text-slate-900 dark:text-slate-100">{ROLE_LABEL[option]}</span>
                  <span className="block text-xs text-slate-500 dark:text-slate-400">{ROLE_DESCRIPTION[option]}</span>
                </span>
              </label>
            ))}
          </div>
          {errors.role && <span className="mt-1 block text-xs font-medium text-red-600 dark:text-red-400">{errors.role}</span>}
        </fieldset>
      </form>
    </Modal>
  );
}

function CredencialModal({ credencial, onClose }: { credencial: Credencial | null; onClose: () => void }) {
  const toast = useToast();
  const [copiado, setCopiado] = useState<'clave' | 'mensaje' | null>(null);
  if (!credencial) return null;

  const { member, password, nueva } = credencial;
  const url = `${window.location.origin}/admin/login`;
  const nombre = member.name.replace(/^(dra?\.?|doctora?)\s+/i, '').split(/\s+/)[0] || member.name;
  const mensaje = [
    `Hola ${nombre}, ${nueva ? 'ya tienes acceso' : 'te generé una contraseña nueva para entrar'} al panel del consultorio GYNE-AC.`,
    '',
    `Entra en: ${url}`,
    `Correo: ${member.email}`,
    `Contraseña temporal: ${password}`,
    '',
    'Al entrar te pedirá crear tu propia contraseña.',
  ].join('\n');

  const copy = async (text: string, which: 'clave' | 'mensaje') => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiado(which);
      setTimeout(() => setCopiado(null), 2500);
    } catch {
      toast('No pude copiar: selecciónalo y cópialo a mano.', 'error');
    }
  };

  const close = () => {
    setCopiado(null);
    onClose();
  };

  return (
    <Modal
      open
      onClose={close}
      size="sm"
      title={nueva ? 'Cuenta creada' : 'Contraseña temporal nueva'}
      subtitle={`${member.name} · ${ROLE_LABEL[member.role]}`}
      footer={
        <>
          <Button variant="outline" icon={copiado === 'mensaje' ? Check : Copy} onClick={() => copy(mensaje, 'mensaje')}>
            {copiado === 'mensaje' ? 'Mensaje copiado' : 'Copiar mensaje'}
          </Button>
          <Button onClick={close} data-autofocus>
            Listo
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <dl className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm dark:border-slate-700 dark:bg-slate-800/60">
          <div>
            <dt className="text-xs font-medium text-slate-500 dark:text-slate-400">Entra en</dt>
            <dd className="break-all font-medium text-slate-900 dark:text-slate-100">{url}</dd>
          </div>
          <div>
            <dt className="text-xs font-medium text-slate-500 dark:text-slate-400">Correo</dt>
            <dd className="break-all font-medium text-slate-900 dark:text-slate-100">{member.email}</dd>
          </div>
          <div>
            <dt className="text-xs font-medium text-slate-500 dark:text-slate-400">Contraseña temporal</dt>
            <dd className="flex items-center justify-between gap-2">
              <span className="select-all font-mono text-lg font-semibold tracking-wide text-slate-900 dark:text-white">{password}</span>
              <Button variant="ghost" size="sm" icon={copiado === 'clave' ? Check : Copy} onClick={() => copy(password, 'clave')}>
                {copiado === 'clave' ? 'Copiada' : 'Copiar'}
              </Button>
            </dd>
          </div>
        </dl>
        <Notice tone="warning">
          Esta contraseña se muestra <strong>solo ahora</strong>. Envíasela por un medio privado (por ejemplo, un WhatsApp directo). Si se
          pierde, genera otra con «Nueva contraseña».
        </Notice>
      </div>
    </Modal>
  );
}

function ConfirmModal({ confirmacion, onClose }: { confirmacion: Confirmacion | null; onClose: () => void }) {
  const [running, setRunning] = useState(false);
  if (!confirmacion) return null;
  const run = async () => {
    setRunning(true);
    try {
      await confirmacion.run();
    } finally {
      setRunning(false);
      onClose();
    }
  };
  return (
    <Modal
      open
      onClose={onClose}
      size="sm"
      title={confirmacion.title}
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={running}>
            Cancelar
          </Button>
          <Button variant={confirmacion.danger ? 'danger' : 'primary'} onClick={run} loading={running} data-autofocus>
            {confirmacion.action}
          </Button>
        </>
      }
    >
      <p className="text-sm text-slate-600 dark:text-slate-300">{confirmacion.text}</p>
    </Modal>
  );
}
