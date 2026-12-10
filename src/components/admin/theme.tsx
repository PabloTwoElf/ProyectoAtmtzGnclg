'use client';

/**
 * Modo claro / oscuro del panel. Se guarda en una cookie para que el servidor pinte el tema correcto
 * desde el primer momento (sin parpadeo). Solo afecta al panel, no a la web pública.
 */
import { createContext, useCallback, useContext, useState, type ReactNode } from 'react';

import { THEME_COOKIE, type Theme } from './theme-cookie';

const ThemeContext = createContext<{ theme: Theme; toggle: () => void }>({ theme: 'light', toggle: () => undefined });

export function AdminTheme({ initial, children }: { initial: Theme; children: ReactNode }) {
  const [theme, setTheme] = useState<Theme>(initial);
  const toggle = useCallback(() => {
    setTheme((current) => {
      const next = current === 'dark' ? 'light' : 'dark';
      document.cookie = `${THEME_COOKIE}=${next}; path=/; max-age=31536000; samesite=lax`;
      return next;
    });
  }, []);

  return (
    <ThemeContext.Provider value={{ theme, toggle }}>
      <div className={theme === 'dark' ? 'dark' : ''} style={{ colorScheme: theme }}>
        <div className="min-h-screen bg-slate-50 text-slate-900 antialiased dark:bg-slate-950 dark:text-slate-100">{children}</div>
      </div>
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  return useContext(ThemeContext);
}
