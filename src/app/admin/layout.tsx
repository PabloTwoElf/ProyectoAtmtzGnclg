import type { Metadata } from 'next';
import { cookies } from 'next/headers';
import { AdminTheme } from '@/components/admin/theme';
import { THEME_COOKIE } from '@/components/admin/theme-cookie';

export const metadata: Metadata = {
  title: { absolute: 'Panel del consultorio · GYNE-AC' },
  robots: { index: false, follow: false },
  // Instalable en el celular: en iPhone los avisos solo llegan si el panel se abre desde la pantalla de inicio
  manifest: '/admin.webmanifest',
  appleWebApp: { capable: true, title: 'GYNE-AC', statusBarStyle: 'default' },
};

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  const theme = cookies().get(THEME_COOKIE)?.value === 'dark' ? 'dark' : 'light';
  return <AdminTheme initial={theme}>{children}</AdminTheme>;
}
