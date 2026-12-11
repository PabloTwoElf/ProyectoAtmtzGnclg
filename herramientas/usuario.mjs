#!/usr/bin/env node
/**
 * Lo normal es dar acceso desde el panel (Equipo → Dar acceso). Esto es el plan B desde la terminal:
 *
 * npm run usuario -- correo@ejemplo.com "Nombre" [admin|doctor|asistente]
 *   Crea un usuario del panel o le cambia la contraseña (la pide sin mostrarla).
 *   A una cuenta que ya existe solo se le cambia el nombre o el rol si los escribes.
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
  fail('Uso: npm run usuario -- correo@ejemplo.com "Nombre" [admin|doctor|asistente]   ·   --desactivar para quitar el acceso');
}
const ROLES = ['admin', 'doctor', 'asistente'];
const deactivate = rest.includes('--desactivar');
const roleArg = rest.find((a) => ROLES.includes(a));
const name = rest.find((a) => !a.startsWith('--') && !ROLES.includes(a));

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

const existing = await api(`staff_users?select=id,role&email=eq.${encodeURIComponent(email)}`);
const current = Array.isArray(existing.body) ? existing.body[0] : null;
const role = roleArg || current?.role || 'doctor';
const res = await api('staff_users?on_conflict=email', {
  method: 'POST',
  headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
  body: JSON.stringify({
    email,
    ...(name || !current ? { name: name || email.split('@')[0] } : {}),
    role,
    active: true,
    must_change_password: false,
    password_hash: await hashPassword(password),
  }),
});
if (!res.ok) fail(`Supabase respondió ${res.status}: ${res.body?.message ?? ''}`);
console.log(`\x1b[32m✓\x1b[0m ${email} (${role}) puede entrar en /admin`);
