import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { AdminShell } from '@/components/admin/AdminShell';
import { SIDEBAR_COOKIE } from '@/components/admin/theme-cookie';
import { authSecret, dataMode } from '@/lib/data-mode';
import { SESSION_COOKIE, verifySession } from '@/lib/auth/session-token';

export const dynamic = 'force-dynamic';

/** Todo lo que está dentro de (panel) exige sesión (el middleware ya lo revisa; esto es una segunda barrera). */
export default async function PanelLayout({ children }: { children: React.ReactNode }) {
  const store = cookies();
  const session = await verifySession(store.get(SESSION_COOKIE)?.value, authSecret());
  if (!session) redirect('/admin/login');

  return (
    <AdminShell
      user={{ name: session.name, email: session.email, role: session.role }}
      mode={dataMode()}
      initialCollapsed={store.get(SIDEBAR_COOKIE)?.value === '1'}
    >
      {children}
    </AdminShell>
  );
}
