/**
 * Lectura y escritura de .env.local sin dependencias.
 * Acepta los nombres "a mano" que se suelen pegar (SUPABASE, scretkey, SUPABASEKEY…) y los pasa a los oficiales.
 */
import { existsSync, readFileSync, writeFileSync, copyFileSync } from 'node:fs';

/** Nombre oficial ← nombres alternativos que se aceptan */
export const ALIAS = {
  NEXT_PUBLIC_SUPABASE_URL: ['SUPABASE_URL', 'SUPABASE', 'SUPABASEURL', 'URL_SUPABASE'],
  SUPABASE_SERVICE_ROLE_KEY: ['SUPABASE_SECRET_KEY', 'SUPABASE_SECRET', 'SECRET_KEY', 'SECRETKEY', 'SCRETKEY', 'SERVICE_ROLE_KEY', 'SERVICE_ROLE'],
  NEXT_PUBLIC_SUPABASE_ANON_KEY: ['SUPABASE_ANON_KEY', 'SUPABASE_PUBLISHABLE_KEY', 'SUPABASEKEY', 'SUPABASE_KEY', 'PUBLISHABLE_KEY', 'ANON_KEY'],
};

export function parseEnv(text) {
  const entries = [];
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    const match = line.match(/^(?:export\s+)?([A-Za-z_][A-Za-z0-9_.-]*)\s*=\s*(.*)$/);
    if (!match || line.startsWith('#')) {
      entries.push({ raw });
      continue;
    }
    let value = match[2].trim();
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) value = value.slice(1, -1);
    entries.push({ key: match[1], value });
  }
  return entries;
}

export function readEnvFile(file) {
  return existsSync(file) ? parseEnv(readFileSync(file, 'utf8')) : [];
}

/** Valor de una variable oficial buscando también sus alias (sin importar mayúsculas). */
export function pick(entries, name) {
  const names = [name, ...(ALIAS[name] ?? [])].map((n) => n.toUpperCase());
  for (const candidate of names) {
    const found = entries.find((e) => e.key && e.key.toUpperCase() === candidate && e.value);
    if (found) return found.value;
  }
  return '';
}

/**
 * Reescribe el archivo con los nombres oficiales: quita los alias, conserva el resto (comentarios incluidos)
 * y guarda una copia en <archivo>.bak la primera vez.
 */
export function writeEnvFile(file, entries, values) {
  const aliasNames = new Set(Object.values(ALIAS).flat().map((n) => n.toUpperCase()));
  const official = new Set(Object.keys(values).map((n) => n.toUpperCase()));
  const kept = entries.filter((e) => !e.key || (!aliasNames.has(e.key.toUpperCase()) && !official.has(e.key.toUpperCase())));
  while (kept.length && !kept[kept.length - 1].key && !kept[kept.length - 1].raw.trim()) kept.pop();
  const lines = kept.map((e) => (e.key ? `${e.key}=${quote(e.value)}` : e.raw));
  lines.push('', '# --- GYNE-AC (lo escribe npm run configurar) ---');
  for (const [key, value] of Object.entries(values)) if (value) lines.push(`${key}=${quote(value)}`);
  if (existsSync(file) && !existsSync(`${file}.bak`)) copyFileSync(file, `${file}.bak`);
  writeFileSync(file, `${lines.join('\n').replace(/^\n+/, '')}\n`, 'utf8');
}

function quote(value) {
  return /[\s#"'=]/.test(value) ? `"${value.replace(/"/g, '\\"')}"` : value;
}
