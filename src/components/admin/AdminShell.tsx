'use client';

/**
 * Estructura del panel: menú lateral plegable (escritorio), menú deslizable (celular),
 * barra superior con modo claro/oscuro y cierre de sesión.
 */
import { useEffect, useState, type ReactNode } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  CalendarDays,
  ChevronsLeft,
  ChevronsRight,
  ExternalLink,
  KeyRound,
  LayoutDashboard,
  Lock,
  LogOut,
  Megaphone,
  Menu,
  Moon,
  Pill,
  Receipt,
  Settings,
  ShieldCheck,
  Sun,
  Users,
  X,
} from 'lucide-react';
import Logo from '@/assets/logo.svg';
import { capitalizeFirst, formatDateLong, todayInClinic } from '@/lib/schedule';
import { initials } from '@/lib/medical/format';
import { ROLE_LABEL, SIN_PERMISO, permisoDeRuta, puede, type StaffRole } from '@/lib/auth/roles';
import { CambiarClaveModal } from './CambiarClaveModal';
import { SesionProvider, type ShellUser } from './sesion';
import { useTheme } from './theme';
import { SIDEBAR_COOKIE } from './theme-cookie';
import { EmptyState, ToastProvider, cx } from './ui';

export type { ShellUser };

const NAV = [
  { href: '/admin/dashboard', label: 'Panel', icon: LayoutDashboard },
  { href: '/admin/agenda', label: 'Agenda', icon: CalendarDays },
  { href: '/admin/pacientes', label: 'Pacientes', icon: Users },
  { href: '/admin/recetas', label: 'Recetas', icon: Pill },
  { href: '/admin/facturacion', label: 'Facturación', icon: Receipt },
  { href: '/admin/publicaciones', label: 'Publicaciones', icon: Megaphone },
  { href: '/admin/equipo', label: 'Equipo', icon: ShieldCheck },
  { href: '/admin/ajustes', label: 'Ajustes', icon: Settings },
];

/** Cada rol ve en el menú solo las secciones que puede usar. */
function navFor(role: StaffRole) {
  return NAV.filter(({ href }) => {
    const permiso = permisoDeRuta(href);
    return !permiso || puede(role, permiso);
  });
}


function ThemeButton({ className }: { className?: string }) {
  const { theme, toggle } = useTheme();
  return (
    <button
      type="button"
      onClick={toggle}
      className={cx(
        'flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 transition hover:bg-slate-100 hover:text-slate-800 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100',
        className
      )}
      aria-label={theme === 'dark' ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro'}
      title={theme === 'dark' ? 'Modo claro' : 'Modo oscuro'}
    >
      {theme === 'dark' ? <Sun className="h-[18px] w-[18px]" /> : <Moon className="h-[18px] w-[18px]" />}
    </button>
  );
}

async function logout() {
  await fetch('/api/admin/auth/logout', { method: 'POST', credentials: 'same-origin' }).catch(() => undefined);
  window.location.href = '/admin/login';
}

function NavLinks({ role, collapsed, onNavigate }: { role: StaffRole; collapsed: boolean; onNavigate?: () => void }) {
  const pathname = usePathname();
  return (
    <nav className="flex flex-1 flex-col gap-1 px-3" aria-label="Secciones del panel">
      {navFor(role).map(({ href, label, icon: Icon }) => {
        const active = pathname === href || pathname.startsWith(`${href}/`);
        return (
          <Link
            key={href}
            href={href}
            onClick={onNavigate}
            title={collapsed ? label : undefined}
            aria-current={active ? 'page' : undefined}
            className={cx(
              'group flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold transition',
              collapsed && 'justify-center px-0',
              active
                ? 'bg-brand-600 text-white shadow-sm shadow-brand-600/30 dark:bg-brand-500'
                : 'text-slate-600 hover:bg-brand-50 hover:text-brand-700 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white'
            )}
          >
            <Icon className="h-5 w-5 shrink-0" aria-hidden />
            {!collapsed && <span className="truncate">{label}</span>}
          </Link>
        );
      })}
    </nav>
  );
}

function Brand({ collapsed }: { collapsed: boolean }) {
  return (
    <Link href="/admin/dashboard" className={cx('flex items-center gap-2.5', collapsed && 'justify-center')}>
      <Image src={Logo} alt="" width={34} height={34} className="shrink-0" priority />
      {!collapsed && (
        <span className="min-w-0 leading-tight">
          <span className="block text-[15px] font-bold tracking-tight text-slate-900 dark:text-white">GYNE-AC</span>
          <span className="block truncate text-[11px] font-medium text-slate-500 dark:text-slate-400">Panel del consultorio</span>
        </span>
      )}
    </Link>
  );
}

function UserBox({ user, collapsed, onPassword }: { user: ShellUser; collapsed: boolean; onPassword: () => void }) {
  return (
    <div className={cx('border-t border-slate-200/80 p-3 dark:border-slate-800', collapsed && 'flex flex-col items-center gap-2')}>
      <div className={cx('flex items-center gap-3', collapsed ? 'justify-center' : 'px-1')}>
        <span
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-sea-500 to-brand-600 text-xs font-bold text-white"
          title={collapsed ? `${user.name} · ${user.email} · ${ROLE_LABEL[user.role]}` : undefined}
        >
          {initials(user.name)}
        </span>
        {!collapsed && (
          <span className="min-w-0 flex-1 leading-tight">
            <span className="block truncate text-sm font-semibold text-slate-800 dark:text-slate-100">{user.name}</span>
            <span className="block truncate text-xs text-slate-500 dark:text-slate-400" title={user.email}>
              {ROLE_LABEL[user.role]} · {user.email}
            </span>
          </span>
        )}
      </div>
      <div className={cx('mt-2 flex gap-1', collapsed ? 'flex-col' : 'flex-wrap')}>
        <button
          type="button"
          onClick={onPassword}
          title="Cambiar contraseña"
          className={cx(
            'flex h-9 items-center justify-center gap-2 rounded-lg text-xs font-semibold text-slate-500 transition hover:bg-slate-100 hover:text-slate-800 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100',
            collapsed ? 'w-9' : 'w-full'
          )}
        >
          <KeyRound className="h-4 w-4" aria-hidden />
          {!collapsed && 'Cambiar contraseña'}
        </button>
        <a
          href="/"
          target="_blank"
          rel="noopener"
          title="Ver la web pública"
          className={cx(
            'flex h-9 items-center justify-center gap-2 rounded-lg text-xs font-semibold text-slate-500 transition hover:bg-slate-100 hover:text-slate-800 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100',
            collapsed ? 'w-9' : 'flex-1'
          )}
        >
          <ExternalLink className="h-4 w-4" aria-hidden />
          {!collapsed && 'Ver web'}
        </a>
        <button
          type="button"
          onClick={logout}
          title="Cerrar sesión"
          className={cx(
            'flex h-9 items-center justify-center gap-2 rounded-lg text-xs font-semibold text-slate-500 transition hover:bg-red-50 hover:text-red-700 dark:text-slate-400 dark:hover:bg-red-500/10 dark:hover:text-red-300',
            collapsed ? 'w-9' : 'flex-1'
          )}
        >
          <LogOut className="h-4 w-4" aria-hidden />
          {!collapsed && 'Salir'}
        </button>
      </div>
    </div>
  );
}

export function AdminShell({
  user,
  mode,
  initialCollapsed,
  children,
}: {
  user: ShellUser;
  mode: 'supabase' | 'local' | 'off';
  initialCollapsed: boolean;
  children: ReactNode;
}) {
  const [collapsed, setCollapsed] = useState(initialCollapsed);
  const [drawer, setDrawer] = useState(false);
  const [clave, setClave] = useState(false);
  const [mustChange, setMustChange] = useState(Boolean(user.mustChangePassword));
  const pathname = usePathname();
  const router = useRouter();
  const today = capitalizeFirst(formatDateLong(todayInClinic()));
  const permiso = permisoDeRuta(pathname);
  const allowed = !permiso || puede(user.role, permiso);
  const openPassword = () => {
    setDrawer(false);
    setClave(true);
  };

  useEffect(() => setDrawer(false), [pathname]);
  useEffect(() => {
    if (!drawer) return;
    const onKey = (event: KeyboardEvent) => event.key === 'Escape' && setDrawer(false);
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [drawer]);

  const toggleCollapsed = () => {
    const next = !collapsed;
    setCollapsed(next);
    document.cookie = `${SIDEBAR_COOKIE}=${next ? '1' : '0'}; path=/; max-age=31536000; samesite=lax`;
  };

  return (
    <SesionProvider value={user}>
      <ToastProvider>
        {/* Menú lateral (escritorio) */}
        <aside
          className={cx(
            'fixed inset-y-0 left-0 z-30 hidden flex-col border-r border-slate-200/80 bg-white transition-[width] duration-200 dark:border-slate-800 dark:bg-slate-900 lg:flex',
            collapsed ? 'w-[76px]' : 'w-64'
          )}
        >
          <div className={cx('flex h-16 items-center', collapsed ? 'justify-center px-2' : 'px-5')}>
            <Brand collapsed={collapsed} />
          </div>
          <NavLinks role={user.role} collapsed={collapsed} />
          <div className={cx('px-3 pb-2', collapsed && 'flex justify-center')}>
            <button
              type="button"
              onClick={toggleCollapsed}
              className="flex h-9 items-center gap-2 rounded-lg px-3 text-xs font-semibold text-slate-500 transition hover:bg-slate-100 hover:text-slate-800 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
              aria-label={collapsed ? 'Expandir menú' : 'Plegar menú'}
              title={collapsed ? 'Expandir menú' : 'Plegar menú'}
            >
              {collapsed ? <ChevronsRight className="h-4 w-4" /> : <ChevronsLeft className="h-4 w-4" />}
              {!collapsed && 'Plegar menú'}
            </button>
          </div>
          <UserBox user={user} collapsed={collapsed} onPassword={openPassword} />
        </aside>

        {/* Menú deslizable (celular y tablet) */}
        {drawer && (
          <div className="fixed inset-0 z-40 lg:hidden">
            <div className="absolute inset-0 bg-slate-950/50 backdrop-blur-sm" onClick={() => setDrawer(false)} aria-hidden />
            <aside className="absolute inset-y-0 left-0 flex w-72 max-w-[85vw] flex-col bg-white shadow-2xl dark:bg-slate-900">
              <div className="flex h-16 items-center justify-between px-5">
                <Brand collapsed={false} />
                <button
                  type="button"
                  onClick={() => setDrawer(false)}
                  className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                  aria-label="Cerrar menú"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
              <NavLinks role={user.role} collapsed={false} onNavigate={() => setDrawer(false)} />
              <UserBox user={user} collapsed={false} onPassword={openPassword} />
            </aside>
          </div>
        )}

        <div className={cx('transition-[padding] duration-200', collapsed ? 'lg:pl-[76px]' : 'lg:pl-64')}>
          {/* Barra superior */}
          <header className="sticky top-0 z-20 flex h-16 items-center gap-3 border-b border-slate-200/80 bg-white/85 px-4 backdrop-blur dark:border-slate-800 dark:bg-slate-900/85 sm:px-6">
            <button
              type="button"
              onClick={() => setDrawer(true)}
              className="-ml-1 rounded-lg p-2 text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800 lg:hidden"
              aria-label="Abrir menú"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="lg:hidden">
              <Brand collapsed />
            </div>
            <p className="hidden truncate text-sm font-medium text-slate-500 dark:text-slate-400 sm:block">{today}</p>
            <div className="ml-auto flex items-center gap-1">
              <ThemeButton />
              <span
                className="ml-1 flex h-9 w-9 items-center justify-center rounded-full bg-gradient-to-br from-sea-500 to-brand-600 text-xs font-bold text-white lg:hidden"
                title={user.name}
              >
                {initials(user.name)}
              </span>
            </div>
          </header>

          {mode === 'local' && (
            <div className="border-b border-amber-200 bg-amber-50 px-4 py-2 text-xs text-amber-900 dark:border-amber-500/20 dark:bg-amber-500/10 dark:text-amber-100 sm:px-6">
              <strong>Modo demostración:</strong> los datos son ficticios y se guardan solo en esta computadora (carpeta
              <code className="mx-1 rounded bg-amber-100 px-1 dark:bg-amber-500/20">.data</code>). Para usar la base real:
              <code className="ml-1 rounded bg-amber-100 px-1 dark:bg-amber-500/20">npm run configurar</code>
            </div>
          )}

          <main className="mx-auto w-full max-w-7xl px-4 py-5 sm:px-6 sm:py-7 lg:px-8">
            {allowed ? (
              children
            ) : (
              <EmptyState icon={Lock} title="Esta sección no está disponible para tu cuenta" text={permiso ? SIN_PERMISO[permiso] : undefined} />
            )}
          </main>
        </div>

        <CambiarClaveModal
          open={clave || mustChange}
          forced={mustChange}
          onClose={() => setClave(false)}
          onDone={() => {
            setClave(false);
            setMustChange(false);
            router.refresh();
          }}
        />
      </ToastProvider>
    </SesionProvider>
  );
}
