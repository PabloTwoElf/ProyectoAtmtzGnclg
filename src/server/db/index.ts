import { dataMode } from '@/lib/data-mode';
import type { Repository } from './repository';
import { LocalRepository } from './local';
import { SupabaseRepository } from './supabase';

let supabaseRepo: SupabaseRepository | null = null;
let localRepo: LocalRepository | null = null;

/** Repositorio según el modo (ver src/lib/data-mode.ts). null = sistema apagado. */
export function getRepo(): Repository | null {
  const mode = dataMode();
  if (mode === 'supabase') return (supabaseRepo ??= new SupabaseRepository());
  if (mode === 'local') return (localRepo ??= new LocalRepository());
  return null;
}

export type { Repository } from './repository';
