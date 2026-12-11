#!/usr/bin/env node
/**
 * npm run google                 → guarda la credencial de Google (Client ID y Client Secret) en .env.local y en Vercel,
 *                                  vuelve a desplegar producción y comprueba que el panel la vea.
 * npm run google -- --prueba     → muestra lo que haría, sin cambiar nada
 * npm run google -- --sin-vercel → solo .env.local (para probar en tu PC)
 *
 * El secreto se escribe oculto (****) y nunca se imprime. Antes de guardar, se comprueba con Google que la pareja es válida.
 * Después, el doctor entra a /admin/ajustes y pulsa «Conectar con Google».
 *
 * Node sin dependencias. Funciona en PowerShell, cmd y Git Bash.
 */
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync, copyFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import readline from 'node:readline';
import { pick, readEnvFile } from './lib/entorno.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const ENV_FILE = join(ROOT, '.env.local');
const PROJECT = 'ginecac';
const DEFAULT_SITE = 'https://ginecac.vercel.app';
const args = process.argv.slice(2);
const DRY = args.includes('--prueba') || args.includes('--dry');
const NO_VERCEL = args.includes('--sin-vercel');
const WIN = process.platform === 'win32';
const TOTAL = NO_VERCEL ? 2 : 4;

const c = {
  ok: (s) => `\x1b[32m${s}\x1b[0m`,
  warn: (s) => `\x1b[33m${s}\x1b[0m`,
  err: (s) => `\x1b[31m${s}\x1b[0m`,
  bold: (s) => `\x1b[1m${s}\x1b[0m`,
  dim: (s) => `\x1b[2m${s}\x1b[0m`,
};
const step = (n, text) => console.log(`\n${c.bold(`[${n}/${TOTAL}]`)} ${text}`);
const done = (text) => console.log(`  ${c.ok('✓')} ${text}`);
const warn = (text) => console.log(`  ${c.warn('!')} ${text}`);
const fail = (text) => {
  console.error(`\n${c.err('✗')} ${text}`);
  process.exit(1);
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// --- Preguntas en la terminal (también con entrada redirigida). Las secretas se ven como ****.
const rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: Boolean(process.stdin.isTTY) });
let muted = false;
const writeOriginal = rl._writeToOutput?.bind(rl);
if (writeOriginal) {
  rl._writeToOutput = (s) => {
    if (!muted) return writeOriginal(s);
    return writeOriginal(s.includes('\n') ? '\n' : '*');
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
async function ask(question, { secret = false, fallback = '', fallbackLabel = fallback } = {}) {
  const hint = fallback ? c.dim(` [${fallbackLabel}]`) : '';
  process.stdout.write(`  ${question}${hint}: `);
  muted = secret && Boolean(process.stdin.isTTY);
  const answer = await nextLine();
  muted = false;
  if (answer === null) fail('Se cerró la entrada antes de terminar.');
  if (!process.stdin.isTTY || secret) process.stdout.write('\n');
  return answer.trim() || fallback;
}

function quoteArg(arg) {
  return /^[\w@%+=:,./-]+$/.test(arg) ? arg : `"${arg.replace(/"/g, '\\"')}"`;
}

function run(cmd, cmdArgs, { input, capture = true } = {}) {
  // En Windows el CLI de Vercel es un .cmd que necesita shell: una sola línea con argumentos citados.
  const stdio = capture ? 'pipe' : ['pipe', 'inherit', 'inherit'];
  const result = WIN
    ? spawnSync([cmd, ...cmdArgs.map(quoteArg)].join(' '), { cwd: ROOT, input, encoding: 'utf8', shell: true, stdio })
    : spawnSync(cmd, cmdArgs, { cwd: ROOT, input, encoding: 'utf8', stdio });
  return { code: result.status ?? 1, out: (result.stdout || '').trim(), err: (result.stderr || '').trim() };
}

/** Escribe o reemplaza variables en .env.local sin tocar el resto (copia en .env.local.bak la primera vez). */
function upsertEnv(file, values) {
  const text = existsSync(file) ? readFileSync(file, 'utf8') : '';
  const lines = text ? text.replace(/\r\n/g, '\n').replace(/\n+$/, '').split('\n') : [];
  for (const [key, value] of Object.entries(values)) {
    const line = `${key}=${/[\s#"'=]/.test(value) ? `"${value.replace(/"/g, '\\"')}"` : value}`;
    const index = lines.findIndex((l) => new RegExp(`^\\s*(export\\s+)?${key}\\s*=`).test(l));
    if (index >= 0) lines[index] = line;
    else lines.push(line);
  }
  if (existsSync(file) && !existsSync(`${file}.bak`)) copyFileSync(file, `${file}.bak`);
  writeFileSync(file, `${lines.join('\n')}\n`, 'utf8');
}

/**
 * Pregunta a Google si la pareja ID + secreto es válida, con un código inventado:
 * "invalid_client" = no coinciden; "invalid_grant" = la credencial es buena (solo el código era falso).
 */
async function checkWithGoogle(clientId, clientSecret, redirectUri) {
  try {
    const res = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      body: new URLSearchParams({
        code: 'comprobacion-gyneac',
        client_id: clientId,
        client_secret: clientSecret,
        redirect_uri: redirectUri,
        grant_type: 'authorization_code',
      }),
      signal: AbortSignal.timeout(10000),
    });
    const data = await res.json().catch(() => ({}));
    return data.error || (res.ok ? 'ok' : `http_${res.status}`);
  } catch {
    return 'sin_conexion';
  }
}

function productionDeployments() {
  try {
    return JSON.parse(run('vercel', ['ls', '--environment', 'production', '--json']).out).deployments ?? [];
  } catch {
    return [];
  }
}

async function main() {
  console.log(c.bold('\nGYNE-AC · Conectar Google Calendar (credencial de Google)'));
  if (DRY) console.log(c.warn('  Modo prueba: no se cambia nada.'));

  const entries = readEnvFile(ENV_FILE);
  const siteUrl = (pick(entries, 'NEXT_PUBLIC_SITE_URL') || DEFAULT_SITE).replace(/\/+$/, '');
  const site = siteUrl.startsWith('https://') ? siteUrl : DEFAULT_SITE;
  const redirectUri = `${site}/api/admin/google/callback`;

  // 1. Credencial -----------------------------------------------------------
  step(1, 'Credencial de Google (Client ID y Client Secret)');
  console.log(c.dim('  En Google Cloud → APIs y servicios → Credenciales → tu "ID de cliente de OAuth" (aplicación web).'));
  console.log(c.dim(`  Debe tener autorizada la URI de redireccionamiento: ${redirectUri}`));
  const currentId = pick(entries, 'GOOGLE_CLIENT_ID');
  const currentSecret = pick(entries, 'GOOGLE_CLIENT_SECRET');

  let clientId = '';
  for (;;) {
    clientId = (await ask('Client ID', { fallback: currentId })).replace(/\s+/g, '');
    if (/^\d+-[a-z0-9]+\.apps\.googleusercontent\.com$/.test(clientId)) break;
    if (!process.stdin.isTTY) fail('El Client ID no tiene el formato esperado (números-letras.apps.googleusercontent.com).');
    warn('Debe terminar en .apps.googleusercontent.com (cópialo completo desde Google Cloud).');
  }
  let clientSecret = '';
  for (;;) {
    clientSecret = (
      await ask('Client Secret (no se ve al escribir)', { secret: true, fallback: currentSecret, fallbackLabel: currentSecret ? 'Enter = el guardado' : '' })
    ).replace(/\s+/g, '');
    if (clientSecret.length >= 20) break;
    if (!process.stdin.isTTY) fail('Falta el Client Secret.');
    warn('Pega el Client Secret completo (suele empezar con GOCSPX-).');
  }
  if (!clientSecret.startsWith('GOCSPX-')) warn('El Client Secret no empieza con GOCSPX-: revisa que sea el de esta credencial.');

  const check = await checkWithGoogle(clientId, clientSecret, redirectUri);
  if (check === 'invalid_client' || check === 'unauthorized_client') {
    fail('Google dice que el Client ID y el Client Secret no coinciden (o la credencial se borró). Cópialos de nuevo desde Google Cloud.');
  }
  if (check === 'invalid_grant') done('Google acepta la credencial');
  else if (check === 'redirect_uri_mismatch') warn(`Falta autorizar en la credencial la URI ${redirectUri}`);
  else warn(`No se pudo comprobar la credencial con Google (${check}). Sigo igual.`);

  // 2. .env.local -----------------------------------------------------------
  step(2, 'Guardando en .env.local');
  if (DRY) console.log(c.dim('  (prueba) GOOGLE_CLIENT_ID=… y GOOGLE_CLIENT_SECRET=•••• en .env.local'));
  else {
    upsertEnv(ENV_FILE, { GOOGLE_CLIENT_ID: clientId, GOOGLE_CLIENT_SECRET: clientSecret });
    done('.env.local');
  }

  if (NO_VERCEL) {
    console.log(`\n${c.ok('Listo.')} Para probar en tu PC, la credencial también debe autorizar http://localhost:3000/api/admin/google/callback.`);
    return;
  }

  // 3. Vercel ---------------------------------------------------------------
  step(3, 'Vercel: variables y despliegue');
  const who = run('vercel', ['whoami']);
  if (who.code !== 0) fail('No hay sesión en el CLI de Vercel. Ejecuta: vercel login   (o usa: npm run google -- --sin-vercel)');
  if (!existsSync(join(ROOT, '.vercel', 'project.json'))) {
    const link = run('vercel', ['link', '--yes', '--project', PROJECT]);
    if (link.code !== 0) fail(`No se pudo enlazar el proyecto ${PROJECT}:\n${link.err}`);
  }
  done(`Sesión ${who.out.split('\n').pop()}, proyecto ${PROJECT}`);

  const vars = [
    { name: 'GOOGLE_CLIENT_ID', value: clientId, sensitive: false },
    { name: 'GOOGLE_CLIENT_SECRET', value: clientSecret, sensitive: true },
  ];
  for (const v of vars) {
    const envArgs = ['env', 'add', v.name, '--environment', 'production,preview', '--yes', '--force', v.sensitive ? '--sensitive' : '--no-sensitive'];
    if (DRY) {
      console.log(c.dim(`  (prueba) vercel ${envArgs.join(' ')}  ← ${v.sensitive ? '••••' : v.value}`));
      continue;
    }
    const res = run('vercel', envArgs, { input: v.value });
    if (res.code !== 0) fail(`No se pudo guardar ${v.name}:\n${(res.err || res.out).replaceAll(clientSecret, '••••')}`);
    done(v.name);
  }

  // Las variables nuevas solo llegan a la web con un despliegue nuevo
  const latest = productionDeployments().find((d) => d.state === 'READY');
  if (!latest) fail('No encontré un despliegue de producción listo en Vercel.');
  if (DRY) console.log(c.dim(`  (prueba) vercel redeploy ${latest.url} --environment production`));
  else {
    console.log(`  Reconstruyendo ${latest.url} con la credencial (1-2 min)…`);
    const redeploy = run('vercel', ['redeploy', latest.url, '--environment', 'production'], { capture: false });
    if (redeploy.code !== 0) fail('El despliegue falló. Revisa los logs en Vercel.');
  }

  // 4. Comprobación ---------------------------------------------------------
  step(4, 'Comprobando la web publicada');
  if (DRY) console.log(c.dim(`  (prueba) GET ${site}/api/admin/google/conectar`));
  else {
    let code = 0;
    for (let i = 0; i < 6 && code !== 401; i++) {
      code = await fetch(`${site}/api/admin/google`, { redirect: 'manual' }).then((r) => r.status).catch(() => 0);
      if (code !== 401) await sleep(5000);
    }
    if (code === 401) done(`${site}/api/admin/google responde (pide sesión, como debe)`);
    else warn(`${site}/api/admin/google respondió ${code}: puede que el código con Google Calendar aún no esté publicado.`);
  }

  console.log(`\n${c.ok('Listo.')} Ahora el doctor entra a ${c.bold(`${site}/admin/ajustes`)} y pulsa «Conectar con Google».`);
  console.log(c.dim('  Si Google muestra «Google no ha verificado esta app»: Configuración avanzada → Ir a… (la app es del consultorio).'));
}

main()
  .catch((error) => fail(error?.message ?? String(error)))
  .finally(() => rl.close());
