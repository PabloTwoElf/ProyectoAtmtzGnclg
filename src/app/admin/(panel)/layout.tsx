import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { AdminShell } from '@/components/admin/AdminShell';
import { SIDEBAR_COOKIE } from '@/components/admin/theme-cookie';
import { authSecret, dataMode } from '@/lib/data-mode';
import { SESSION_COOKIE, verifySession } from '@/lib/auth/session-token';
import { activeStaff } from '@/server/auth/staff';
import { getRepo } from '@/server/db';

export const dynamic = 'force-dynamic';

/** Todo lo que está dentro de (panel) exige sesión (el middleware ya lo revisa; esto es una segunda barrera). */
export default async function PanelLayout({ children }: { children: React.ReactNode }) {
  const store = cookies();
  const session = await verifySession(store.get(SESSION_COOKIE)?.value, authSecret());
  if (!session) redirect('/admin/login');

  // Rol y nombre al día según la base; si quitaron el acceso o cambió la contraseña, la sesión se cierra
  const repo = getRepo();
  const staff = repo ? await activeStaff(repo, session).catch(() => undefined) : undefined;
  if (staff === null) redirect('/admin/login?salir=1');

  return (
    <AdminShell
      user={{
        name: staff?.name ?? session.name,
        email: staff?.email ?? session.email,
        role: staff?.role ?? session.role,
        mustChangePassword: staff?.mustChangePassword ?? false,
      }}
      mode={dataMode()}
      initialCollapsed={store.get(SIDEBAR_COOKIE)?.value === '1'}
    >
      {children}
    </AdminShell>
  );
}
