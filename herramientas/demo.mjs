#!/usr/bin/env node
/**
 * npm run demo → abre la web y el panel en http://localhost:3000 con datos de prueba guardados en .data/
 *                (no toca Supabase aunque .env.local tenga las claves).
 * Usuario de prueba: doctor@demo.local / Demo2026!
 */
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const next = createRequire(join(ROOT, 'package.json')).resolve('next/dist/bin/next');

console.log('\n\x1b[1mGYNE-AC · modo demo\x1b[0m (datos de prueba en .data/, sin Supabase)');
console.log('  Panel: http://localhost:3000/admin   ·   doctor@demo.local / Demo2026!\n');

const child = spawn(process.execPath, [next, 'dev', ...process.argv.slice(2)], {
  cwd: ROOT,
  stdio: 'inherit',
  env: { ...process.env, DATA_MODE: 'local' },
});
child.on('exit', (code) => process.exit(code ?? 0));
