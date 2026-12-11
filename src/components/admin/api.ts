'use client';

import { useCallback, useEffect, useState } from 'react';

export class ApiError extends Error {
  constructor(
    message: string,
    public readonly status: number,
    public readonly data: Record<string, any> = {}
  ) {
    super(message);
  }
}

/** Llama a la API del panel. Si la sesión expiró, vuelve al login. */
export async function api<T = any>(
  path: string,
  options: { method?: 'GET' | 'POST' | 'PATCH' | 'DELETE'; body?: unknown; form?: FormData } = {}
): Promise<T> {
  const method = options.method ?? (options.body !== undefined || options.form ? 'POST' : 'GET');
  let response: Response;
  try {
    response = await fetch(path, {
      method,
      headers: options.body !== undefined ? { 'Content-Type': 'application/json' } : undefined,
      body: options.form ?? (options.body !== undefined ? JSON.stringify(options.body) : undefined),
      cache: 'no-store',
      credentials: 'same-origin',
    });
  } catch {
    throw new ApiError('Sin conexión. Revisa tu internet e intenta de nuevo.', 0);
  }
  if (response.status === 401 && !path.startsWith('/api/admin/auth/')) {
    window.location.href = `/admin/login?salir=1&next=${encodeURIComponent(window.location.pathname + window.location.search)}`;
    throw new ApiError('Tu sesión expiró. Vuelve a ingresar.', 401);
  }
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new ApiError(data.error || 'Algo salió mal. Intenta de nuevo.', response.status, data);
  return data as T;
}

/** Carga datos de la API y permite recargarlos. `path = null` no carga nada. */
export function useApi<T>(path: string | null) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(Boolean(path));
  const [version, setVersion] = useState(0);

  useEffect(() => {
    if (!path) {
      setLoading(false);
      return;
    }
    let cancelled = false;
    setLoading(true);
    setError('');
    api<T>(path)
      .then((result) => !cancelled && setData(result))
      .catch((err: Error) => !cancelled && setError(err.message))
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [path, version]);

  const reload = useCallback(() => setVersion((v) => v + 1), []);
  return { data, error, loading, reload, setData };
}

/** Errores por campo que devuelve la API ({ fields: { cedula: ['…'] } }) → { cedula: '…' } */
export function fieldErrors(error: unknown): Record<string, string> {
  if (!(error instanceof ApiError) || !error.data.fields) return {};
  return Object.fromEntries(
    Object.entries(error.data.fields as Record<string, string[]>).map(([key, messages]) => [key, messages?.[0] ?? ''])
  );
}
