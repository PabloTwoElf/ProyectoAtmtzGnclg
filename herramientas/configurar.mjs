#!/usr/bin/env node
/**
 * npm run configurar            → deja la web lista con Supabase en Vercel (una sola vez)
 * npm run configurar -- --prueba → muestra lo que haría, sin cambiar nada
 *
 * 1. Copia supabase/schema.sql al portapapeles y abre el editor SQL de Supabase.
 * 2. Comprueba que la URL y la clave funcionen y que las tablas existan.
 * 3. Guarda las variables en Vercel (production y preview).
 * 4. Vuelve a desplegar producción y comprueba que la reserva en línea responda.
 *
 * Node sin dependencias. Funciona en PowerShell, cmd y Git Bash. Requiere el CLI de Vercel con sesión iniciada.
 */
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import readline from 'node:readline';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const PROJECT = 'ginecac';
const DEFAULT_SITE = 'https://ginecac.vercel.app';
const DRY = process.argv.includes('--prueba') || process.argv.includes('--dry');
const WIN = process.platform === 'win32';

const c = {
  ok: (s) => `\x1b[32m${s}\x1b[0m`,
  warn: (s) => `\x1b[33m${s}\x1b[0m`,
  err: (s) => `\x1b[31m${s}\x1b[0m`,
  bold: (s) => `\x1b[1m${s}\x1b[0m`,
  dim: (s) => `\x1b[2m${s}\x1b[0m`,
};
const step = (n, text) => console.log(`\n${c.bold(`[${n}/5]`)} ${text}`);
const fail = (text) => {
  console.error(`\n${c.err('✗')} ${text}`);
  process.exit(1);
};

// --- Preguntas en la terminal. Las líneas se encolan para que funcione también con entrada redirigida.
const rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: Boolean(process.stdin.isTTY) });
let muted = false;
const writeOriginal = rl._writeToOutput?.bind(rl);
if (writeOriginal) {
  rl._writeToOutput = (s) => {
    if (!muted) return writeOriginal(s);
    if (s.includes('\n')) return writeOriginal('\n');
    return writeOriginal('*');
  };
}
const pending = [];
const waiting = [];
let inputClosed = false;
rl.on('line', (line) => (waiting.length ? waiting.shift()(line) : pending.push(line)));
rl.on('close', () => {
  inputClosed = true;
  while (waiting.length) waiting.shift()(null);
});
function nextLine() {
  if (pending.length) return Promise.resolve(pending.shift());
  if (inputClosed) return Promise.resolve(null);
  return new Promise((resolve) => waiting.push(resolve));
}
async function ask(question, { secret = false, fallback = '' } = {}) {
  const hint = fallback ? c.dim(` [${fallback}]`) : '';
  rl.setPrompt(`  ${question}${hint}: `);
  rl.prompt();
  muted = secret && Boolean(process.stdin.isTTY);
  const answer = await nextLine();
  muted = false;
  if (answer === null) fail('Se cerró la entrada antes de terminar.');
  if (!process.stdin.isTTY) process.stdout.write('\n');
  return answer.trim() || fallback;
}

function quote(arg) {
  return /^[\w@%+=:,./-]+$/.test(arg) ? arg : `"${arg.replace(/"/g, '\\"')}"`;
}

function run(cmd, args, { input, capture = true } = {}) {
  // En Windows el CLI es un .cmd/.exe que necesita shell: se arma una sola línea con argumentos citados.
  const result = WIN
    ? spawnSync([cmd, ...args.map(quote)].join(' '), { cwd: ROOT, input, encoding: 'utf8', shell: true, stdio: capture ? 'pipe' : ['pipe', 'inherit', 'inherit'] })
    : spawnSync(cmd, args, { cwd: ROOT, input, encoding: 'utf8', stdio: capture ? 'pipe' : ['pipe', 'inherit', 'inherit'] });
  return { code: result.status ?? 1, out: (result.stdout || '').trim(), err: (result.stderr || '').trim() };
}

function copyToClipboard(file) {
  if (WIN) {
    const ps = `Get-Content -Raw -Encoding UTF8 '${file.replace(/'/g, "''")}' | Set-Clipboard`;
    return spawnSync('powershell', ['-NoProfile', '-Command', ps], { encoding: 'utf8' }).status === 0;
  }
  const tool = process.platform === 'darwin' ? ['pbcopy', []] : ['xclip', ['-selection', 'clipboard']];
  return spawnSync(tool[0], tool[1], { input: readFileSync(file, 'utf8') }).status === 0;
}

function openUrl(url) {
  if (WIN) return spawnSync('cmd', ['/c', 'start', '', url], { stdio: 'ignore' });
  return run(process.platform === 'darwin' ? 'open' : 'xdg-open', [url]);
}

async function checkSupabase(url, key) {
  try {
    const res = await fetch(`${url}/rest/v1/services?select=id&limit=50`, {
      headers: { apikey: key, Authorization: `Bearer ${key}` },
    });
    const body = await res.json().catch(() => ({}));
    if (res.ok) return { ok: true, services: Array.isArray(body) ? body.length : 0 };
    if (res.status === 401 || res.status === 403) return { ok: false, reason: 'clave' };
    if (body?.code === 'PGRST205' || body?.code === '42P01' || res.status === 404) return { ok: false, reason: 'tablas' };
    return { ok: false, reason: `respuesta ${res.status}: ${body?.message || ''}` };
  } catch (error) {
    return { ok: false, reason: `no responde (${error.cause?.code || error.message})` };
  }
}

async function main() {
  console.log(c.bold('\nConfigurar la web del Dr. Álex Criollo (Supabase + Vercel)'));
  if (DRY) console.log(c.warn('Modo prueba: no se cambia nada en Vercel.'));

  // 1. Vercel
  step(1, 'Revisando Vercel…');
  const who = run('vercel', ['whoami']);
  if (who.code !== 0) fail('No hay sesión en el CLI de Vercel. Ejecuta: vercel login');
  const account = who.out.split('\n').pop();
  if (!existsSync(join(ROOT, '.vercel', 'project.json'))) {
    const link = run('vercel', ['link', '--yes', '--project', PROJECT]);
    if (link.code !== 0) fail(`No se pudo enlazar el proyecto ${PROJECT}:\n${link.err}`);
  }
  console.log(`  ${c.ok('✓')} Sesión ${account}, proyecto ${PROJECT}`);

  // 2. Supabase: tablas
  step(2, 'Base de datos (Supabase)');
  console.log(c.dim('  Supabase > tu proyecto > Project Settings > API (o Data API).'));
  let supabaseUrl = '';
  while (!/^https:\/\/[a-z0-9]{10,}\.supabase\.co$/.test(supabaseUrl)) {
    supabaseUrl = (await ask('URL del proyecto (https://xxxx.supabase.co)')).replace(/\/+$/, '');
    if (!/^https:\/\/[a-z0-9]{10,}\.supabase\.co$/.test(supabaseUrl)) console.log(c.warn('  Debe verse así: https://abcdefghijklmnop.supabase.co'));
  }
  const ref = new URL(supabaseUrl).hostname.split('.')[0];

  let serviceKey = '';
  while (!serviceKey) {
    serviceKey = await ask('Clave service_role / secret (no se muestra)', { secret: true });
  }

  let check = await checkSupabase(supabaseUrl, serviceKey);
  if (!check.ok && check.reason === 'clave') fail('La clave no es válida. Copia la "service_role" (o "secret"), no la "anon".');
  if (!check.ok && check.reason === 'tablas') {
    const schema = join(ROOT, 'supabase', 'schema.sql');
    const copied = copyToClipboard(schema);
    console.log(`  Faltan las tablas. ${copied ? c.ok('Copié supabase/schema.sql al portapapeles.') : `Copia el contenido de ${schema}.`}`);
    openUrl(`https://supabase.com/dashboard/project/${ref}/sql/new`);
    console.log('  Se abrió el editor SQL: pega (Ctrl+V) y pulsa Run.');
    await ask('Pulsa Enter cuando termine de ejecutarse');
    check = await checkSupabase(supabaseUrl, serviceKey);
  }
  if (!check.ok) fail(`Supabase todavía no responde bien (${check.reason}). Revisa el paso del SQL y vuelve a ejecutar npm run configurar.`);
  console.log(`  ${c.ok('✓')} Tablas listas (${check.services} servicios cargados)`);

  // 3. Datos de la web
  step(3, 'Datos de la web');
  let adminKey = await ask('Contraseña para entrar a /admin (Enter = generar una segura)', { secret: true });
  let generated = false;
  if (!adminKey) {
    adminKey = randomBytes(12).toString('base64url');
    generated = true;
  } else if (adminKey.length < 10) {
    fail('Usa una contraseña de al menos 10 caracteres.');
  }
  const siteUrl = (await ask('Dirección pública de la web', { fallback: DEFAULT_SITE })).replace(/\/+$/, '');
  const gaId = await ask('ID de GA4 directo (G-XXXX). Enter si GA4 ya está dentro de GTM', { fallback: '' });
  const reviewUrl = await ask('Enlace "Pedir reseñas" de Google Business (Enter para omitir)', { fallback: '' });
  const gscToken = await ask('Código de verificación de Search Console (Enter para omitir)', { fallback: '' });

  const vars = [
    { name: 'NEXT_PUBLIC_SUPABASE_URL', value: supabaseUrl, sensitive: false },
    { name: 'SUPABASE_SERVICE_ROLE_KEY', value: serviceKey, sensitive: true },
    { name: 'ADMIN_API_KEY', value: adminKey, sensitive: true },
    { name: 'NEXT_PUBLIC_SITE_URL', value: siteUrl, sensitive: false },
    gaId && { name: 'NEXT_PUBLIC_GA_ID', value: gaId, sensitive: false },
    reviewUrl && { name: 'GOOGLE_REVIEW_URL', value: reviewUrl, sensitive: false },
    gscToken && { name: 'NEXT_PUBLIC_GSC_TOKEN', value: gscToken, sensitive: false },
  ].filter(Boolean);

  // 4. Vercel: variables + despliegue
  step(4, 'Guardando variables en Vercel y desplegando');
  for (const v of vars) {
    const args = ['env', 'add', v.name, '--environment', 'production,preview', '--yes', '--force', v.sensitive ? '--sensitive' : '--no-sensitive'];
    if (DRY) {
      console.log(c.dim(`  (prueba) vercel ${args.join(' ')}  ← ${v.sensitive ? '••••' : v.value}`));
      continue;
    }
    const res = run('vercel', args, { input: v.value });
    if (res.code !== 0) fail(`No se pudo guardar ${v.name}:\n${res.err || res.out}`);
    console.log(`  ${c.ok('✓')} ${v.name}`);
  }

  const list = run('vercel', ['ls', '--environment', 'production', '--json']);
  let latest = '';
  try {
    latest = JSON.parse(list.out).deployments.find((d) => d.state === 'READY')?.url ?? '';
  } catch {
    // sin JSON
  }
  if (!latest) fail('No encontré un despliegue de producción para volver a construir. Haz un push a main.');
  if (DRY) {
    console.log(c.dim(`  (prueba) vercel redeploy ${latest} --environment production`));
  } else {
    console.log(`  Reconstruyendo ${latest} con las variables nuevas (1-2 min)…`);
    const redeploy = run('vercel', ['redeploy', latest, '--environment', 'production'], { capture: false });
    if (redeploy.code !== 0) fail('El despliegue falló. Revisa los logs en Vercel.');
  }

  // 5. Comprobación
  step(5, 'Comprobando la web publicada');
  if (DRY) {
    console.log(c.dim(`  (prueba) GET ${siteUrl}/api/services y ${siteUrl}/reservar`));
  } else {
    const services = await fetch(`${siteUrl}/api/services`).then((r) => r.status).catch(() => 0);
    const reservar = await fetch(`${siteUrl}/reservar`).then((r) => r.status).catch(() => 0);
    const home = await fetch(siteUrl).then((r) => r.text()).catch(() => '');
    const online = home.includes('href="/reservar"');
    console.log(`  ${services === 200 ? c.ok('✓') : c.err('✗')} ${siteUrl}/api/services → ${services}`);
    console.log(`  ${reservar === 200 ? c.ok('✓') : c.err('✗')} ${siteUrl}/reservar → ${reservar}`);
    console.log(`  ${online ? c.ok('✓') : c.warn('!')} Botones "Reservar cita" ${online ? 'apuntan a la reserva en línea' : 'todavía van a WhatsApp (revisa en unos minutos)'}`);
  }

  console.log(`\n${c.ok('Listo.')} Panel del doctor: ${c.bold(`${siteUrl}/admin`)}`);
  if (generated) {
    console.log(`Contraseña del panel (guárdala, no se vuelve a mostrar): ${c.bold(adminKey)}`);
  }
  rl.close();
}

main().catch((error) => {
  rl.close();
  fail(error.message);
});
