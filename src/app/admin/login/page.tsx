import Image from 'next/image';
import Link from 'next/link';
import { ArrowLeft, CalendarDays, FileHeart, Pill, Receipt } from 'lucide-react';
import Logo from '@/assets/logo.svg';
import { dataMode } from '@/lib/data-mode';
import { DEMO_EMAIL, DEMO_PASSWORD } from '@/server/db/seed';
import { LoginForm } from './LoginForm';

export const dynamic = 'force-dynamic';

/** Solo se permite volver a rutas del panel (evita redirecciones a otros sitios). */
function safeNext(next: string | string[] | undefined): string {
  const value = Array.isArray(next) ? next[0] : next;
  return value && value.startsWith('/admin/') && !value.startsWith('//') && !value.startsWith('/admin/login')
    ? value
    : '/admin/dashboard';
}

const FEATURES = [
  { icon: CalendarDays, text: 'Agenda por día, semana y mes' },
  { icon: FileHeart, text: 'Historia clínica gineco-obstétrica' },
  { icon: Pill, text: 'Recetas en PDF con membrete' },
  { icon: Receipt, text: 'Cobros, caja y prefacturas' },
];

export default function LoginPage({ searchParams }: { searchParams: { next?: string | string[] } }) {
  const mode = dataMode();

  return (
    <div className="grid min-h-screen lg:grid-cols-[1.05fr_1fr]">
      {/* Panel de marca */}
      <section className="relative hidden overflow-hidden bg-gradient-to-br from-brand-800 via-brand-700 to-sea-700 p-12 text-white lg:flex lg:flex-col">
        <div className="absolute -right-24 -top-24 h-80 w-80 rounded-full bg-white/10 blur-2xl" aria-hidden />
        <div className="absolute -bottom-32 -left-16 h-96 w-96 rounded-full bg-sea-400/20 blur-3xl" aria-hidden />
        <div className="relative flex items-center gap-3">
          <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-white/95 shadow-lg">
            <Image src={Logo} alt="" width={34} height={34} priority />
          </span>
          <span className="leading-tight">
            <span className="block text-lg font-bold tracking-tight">GYNE-AC</span>
            <span className="block text-sm text-white/75">Ginecología y Obstetricia</span>
          </span>
        </div>
        <div className="relative mt-auto max-w-md">
          <h1 className="font-display text-4xl font-semibold leading-tight">Tu consultorio, en un solo lugar.</h1>
          <p className="mt-3 text-white/80">Dr. Álex Criollo Rodríguez · Ambato</p>
          <ul className="mt-8 space-y-3">
            {FEATURES.map(({ icon: Icon, text }) => (
              <li key={text} className="flex items-center gap-3 text-sm text-white/90">
                <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-white/15">
                  <Icon className="h-4 w-4" aria-hidden />
                </span>
                {text}
              </li>
            ))}
          </ul>
        </div>
        <p className="relative mt-10 text-xs text-white/60">Acceso exclusivo del personal del consultorio.</p>
      </section>

      {/* Formulario */}
      <section className="flex flex-col px-5 py-8 sm:px-10">
        <Link
          href="/"
          className="inline-flex w-fit items-center gap-1.5 text-sm font-medium text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden /> Volver a la web
        </Link>

        <div className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center py-10">
          <div className="mb-8 flex items-center gap-3 lg:hidden">
            <Image src={Logo} alt="" width={40} height={40} priority />
            <span className="leading-tight">
              <span className="block font-bold text-slate-900 dark:text-white">GYNE-AC</span>
              <span className="block text-xs text-slate-500 dark:text-slate-400">Panel del consultorio</span>
            </span>
          </div>

          <h2 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-white">Acceso médico</h2>
          <p className="mt-1.5 text-sm text-slate-500 dark:text-slate-400">Ingresa con tu correo y contraseña.</p>

          {mode === 'off' ? (
            <div className="mt-6 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-100">
              El panel todavía no está conectado a la base de datos. En la computadora del consultorio ejecuta
              <code className="mx-1 rounded bg-amber-100 px-1 dark:bg-amber-500/20">npm run configurar</code>
              y vuelve a intentar.
            </div>
          ) : (
            <LoginForm
              next={safeNext(searchParams.next)}
              demo={mode === 'local' ? { email: DEMO_EMAIL, password: DEMO_PASSWORD } : null}
            />
          )}
        </div>

        <p className="text-center text-xs text-slate-400 dark:text-slate-500">
          La información clínica es confidencial. Cierra sesión al terminar.
        </p>
      </section>
    </div>
  );
}
