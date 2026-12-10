#!/usr/bin/env node
/**
 * npm run usuario -- correo@ejemplo.com "Nombre" [asistente]
 *   Crea un usuario del panel o le cambia la contraseña (la pide sin mostrarla).
 * npm run usuario -- correo@ejemplo.com --desactivar
 *   Le quita el acceso sin borrar nada.
 *
 * Usa las claves de .env.local (npm run configurar las deja ahí).
 */
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import readline from 'node:readline';
import { hashPassword, passwordProblem } from './lib/clave.mjs';
import { pick, readEnvFile } from './lib/entorno.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const [emailArg, ...rest] = process.argv.slice(2);
const fail = (text) => {
  console.error(`\x1b[31m✗\x1b[0m ${text}`);
  process.exit(1);
};

const email = (emailArg || '').trim().toLowerCase();
if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
  fail('Uso: npm run usuario -- correo@ejemplo.com "Nombre" [asistente]   ·   --desactivar para quitar el acceso');
}
const deactivate = rest.includes('--desactivar');
const role = rest.includes('asistente') ? 'asistente' : 'doctor';
const name = rest.find((a) => !a.startsWith('--') && a !== 'asistente' && a !== 'doctor');

const entries = readEnvFile(join(ROOT, '.env.local'));
const url = pick(entries, 'NEXT_PUBLIC_SUPABASE_URL').replace(/\/+$/, '');
const key = pick(entries, 'SUPABASE_SERVICE_ROLE_KEY');
if (!url || !key) fail('Faltan las claves de Supabase en .env.local. Ejecuta primero: npm run configurar');

async function api(path, init = {}) {
  const res = await fetch(`${url}/rest/v1/${path}`, {
    ...init,
    headers: { apikey: key, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json', ...(init.headers ?? {}) },
  });
  return { ok: res.ok, status: res.status, body: await res.json().catch(() => null) };
}

function askSecret(question) {
  return new Promise((resolve) => {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: Boolean(process.stdin.isTTY) });
    const write = rl._writeToOutput?.bind(rl);
    let typing = false;
    if (write) rl._writeToOutput = (s) => (typing ? write(s.includes('\n') ? '\n' : '*') : write(s));
    rl.question(`  ${question}: `, (answer) => {
      rl.close();
      if (!process.stdin.isTTY) process.stdout.write('\n');
      resolve(answer.trim());
    });
    typing = Boolean(process.stdin.isTTY);
  });
}

if (deactivate) {
  const res = await api(`staff_users?email=eq.${encodeURIComponent(email)}`, {
    method: 'PATCH',
    headers: { Prefer: 'return=representation' },
    body: JSON.stringify({ active: false }),
  });
  if (!res.ok || !res.body?.length) fail(`No encontré a ${email}.`);
  console.log(`\x1b[32m✓\x1b[0m ${email} ya no puede entrar al panel.`);
  process.exit(0);
}

let password = '';
while (!password) {
  const first = await askSecret(`Contraseña para ${email}`);
  const problem = passwordProblem(first);
  if (problem) {
    console.log(`  ${problem}`);
    continue;
  }
  if ((await askSecret('Repítela')) !== first) {
    console.log('  No coinciden.');
    continue;
  }
  password = first;
}

const res = await api('staff_users?on_conflict=email', {
  method: 'POST',
  headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
  body: JSON.stringify({ email, name: name || email.split('@')[0], role, active: true, password_hash: await hashPassword(password) }),
});
if (!res.ok) fail(`Supabase respondió ${res.status}: ${res.body?.message ?? ''}`);
console.log(`\x1b[32m✓\x1b[0m ${email} (${role}) puede entrar en /admin`);
