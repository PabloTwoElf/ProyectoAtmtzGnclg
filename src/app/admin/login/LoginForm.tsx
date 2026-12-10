'use client';

import { useState, type FormEvent } from 'react';
import { Eye, EyeOff, LockKeyhole, Mail } from 'lucide-react';
import { api } from '@/components/admin/api';
import { Button, Field, Input, Notice } from '@/components/admin/ui';

export function LoginForm({ next, demo }: { next: string; demo: { email: string; password: string } | null }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [show, setShow] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setError('');
    setLoading(true);
    try {
      await api('/api/admin/auth/login', { body: { email: email.trim(), password } });
      // Recarga completa: el servidor ya ve la cookie de sesión
      window.location.href = next;
    } catch (err) {
      setError((err as Error).message);
      setLoading(false);
    }
  }

  return (
    <form onSubmit={submit} className="mt-6 space-y-4" noValidate>
      {error && <Notice tone="error">{error}</Notice>}

      <Field label="Correo">
        <div className="relative">
          <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden />
          <Input
            type="email"
            autoComplete="username"
            inputMode="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="pl-9"
            placeholder="correo@ejemplo.com"
          />
        </div>
      </Field>

      <Field label="Contraseña">
        <div className="relative">
          <LockKeyhole className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden />
          <Input
            type={show ? 'text' : 'password'}
            autoComplete="current-password"
            aria-label="Contraseña"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="px-9"
          />
          <button
            type="button"
            onClick={() => setShow((v) => !v)}
            className="absolute right-2 top-1/2 -translate-y-1/2 rounded-md p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
            aria-label={show ? 'Ocultar contraseña' : 'Mostrar contraseña'}
          >
            {show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
          </button>
        </div>
      </Field>

      <Button type="submit" size="lg" loading={loading} disabled={!email || !password} className="w-full">
        Ingresar
      </Button>

      {demo && (
        <div className="rounded-xl border border-dashed border-brand-300 bg-brand-50/60 p-3.5 text-sm text-brand-900 dark:border-brand-500/40 dark:bg-brand-500/10 dark:text-brand-100">
          <p className="font-semibold">Modo demostración (solo en tu PC)</p>
          <p className="mt-1 text-xs leading-relaxed">
            Usuario de prueba: <code>{demo.email}</code> · <code>{demo.password}</code>
          </p>
          <button
            type="button"
            onClick={() => {
              setEmail(demo.email);
              setPassword(demo.password);
            }}
            className="mt-2 text-xs font-semibold text-brand-700 underline underline-offset-2 hover:text-brand-900 dark:text-brand-200"
          >
            Completar con el usuario de prueba
          </button>
        </div>
      )}
    </form>
  );
}
