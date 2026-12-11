#!/usr/bin/env node
/**
 * npm run configurar                 → deja todo listo con Supabase: base de datos, usuario del doctor y Vercel
 * npm run configurar -- --prueba     → muestra lo que haría, sin cambiar nada
 * npm run configurar -- --sin-vercel → solo base de datos, usuario y .env.local (para probar en tu PC)
 * npm run configurar -- --clave      → además cambia la contraseña del doctor
 *
 * 1. Lee .env.local (acepta los nombres que pegaste: SUPABASE, scretkey, SUPABASEKEY…) y lo ordena.
 * 2. Crea o actualiza las tablas (supabase/schema.sql). Con SUPABASE_ACCESS_TOKEN lo hace solo;
 *    sin él, copia el SQL al portapapeles y abre el editor de Supabase para pegarlo.
 * 3. Crea el usuario del doctor (contraseña guardada con scrypt, nunca en texto plano).
 * 4. Guarda las variables en Vercel, vuelve a desplegar producción y comprueba que responda.
 *
 * Node sin dependencias. Funciona en PowerShell, cmd y Git Bash.
 */
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import readline from 'node:readline';
import { hashPassword, passwordProblem } from './lib/clave.mjs';
import { pick, readEnvFile, writeEnvFile } from './lib/entorno.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const ENV_FILE = join(ROOT, '.env.local');
const SCHEMA = join(ROOT, 'supabase', 'schema.sql');
const PROJECT = 'ginecac';
const DEFAULT_SITE = 'https://ginecac.vercel.app';
const DEFAULT_ADMIN = { email: 'alexcriollo.go@gmail.com', name: 'Dr. Álex Criollo' };
const args = process.argv.slice(2);
const DRY = args.includes('--prueba') || args.includes('--dry');
const NO_VERCEL = args.includes('--sin-vercel');
const CHANGE_PASSWORD = args.includes('--clave');
const WIN = process.platform === 'win32';
const TOTAL = NO_VERCEL ? 3 : 5;

const c = {
  ok: (s) => `\x1b[32m${s}\x1b[0m`,
  warn: (s) => `\x1b[33m${s}\x1b[0m`,
  err: (s) => `\x1b[31m${s}\x1b[0m`,
  bold: (s) => `\x1b[1m${s}\x1b[0m`,
  dim: (s) => `\x1b[2m${s}\x1b[0m`,
};
const step = (n, text) => console.log(`\n${c.bold(`[${n}/${TOTAL}]`)} ${text}`);
const done = (text) => console.log(`  ${c.ok('✓')} ${text}`);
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
async function ask(question, { secret = false, fallback = '' } = {}) {
  const hint = fallback ? c.dim(` [${fallback}]`) : '';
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

function copyToClipboard(file) {
  if (WIN) {
    const ps = `Get-Content -Raw -Encoding UTF8 '${file.replace(/'/g, "''")}' | Set-Clipboard`;
    return spawnSync('powershell', ['-NoProfile', '-Command', ps], { encoding: 'utf8' }).status === 0;
  }
  const [tool, toolArgs] = process.platform === 'darwin' ? ['pbcopy', []] : ['xclip', ['-selection', 'clipboard']];
  return spawnSync(tool, toolArgs, { input: readFileSync(file, 'utf8') }).status === 0;
}

function openUrl(url) {
  if (WIN) return spawnSync('cmd', ['/c', 'start', '', url], { stdio: 'ignore' });
  return spawnSync(process.platform === 'darwin' ? 'open' : 'xdg-open', [url], { stdio: 'ignore' });
}

function git(gitArgs) {
  const result = spawnSync('git', gitArgs, { cwd: ROOT, encoding: 'utf8' });
  return result.status === 0 ? result.stdout.trim() : '?';
}

function productionDeployments() {
  try {
    return JSON.parse(run('vercel', ['ls', '--environment', 'production', '--json']).out).deployments ?? [];
  } catch {
    return [];
  }
}

/** Espera a que Vercel termine de construir el commit subido y devuelve su URL (hasta ~8 min). */
async function deploymentOf(commit) {
  for (let i = 0; i < 48; i++) {
    const deployment = productionDeployments().find((d) => d.meta?.githubCommitSha === commit);
    if (deployment?.state === 'READY') return deployment.url;
    if (deployment && ['ERROR', 'CANCELED'].includes(deployment.state)) {
      fail(`El despliegue de ${commit.slice(0, 7)} falló en Vercel (${deployment.state}). Revisa los logs en Vercel.`);
    }
    if (i === 0) console.log(`  Esperando a que Vercel termine de construir ${commit.slice(0, 7)}…`);
    await sleep(10000);
  }
  return '';
}

// ---------------------------------------------------------------------------
// Supabase: API REST con la clave secreta (nunca se imprime)
// ---------------------------------------------------------------------------

function restClient(url, key) {
  return async (path, init = {}) => {
    const res = await fetch(`${url}/rest/v1/${path}`, {
      ...init,
      headers: { apikey: key, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json', ...(init.headers ?? {}) },
    });
    const body = await res.json().catch(() => null);
    return { status: res.status, ok: res.ok, body };
  };
}

/** ¿Están todas las tablas y columnas que usa esta versión del sistema? */
async function schemaStatus(api) {
  const probes = [
    'services?select=id&limit=1',
    'staff_users?select=id,password_hash,must_change_password&limit=1',
    'patients?select=id,search_text,fpp_eco,archived_at&limit=1',
    'evolutions?select=id,vitals,diagnoses&limit=1',
    'attachments?select=id,storage_path&limit=1',
    'prescriptions?select=id,folio,items&limit=1',
    'prescription_templates?select=id&limit=1',
    'charges?select=id,folio,billing,invoice_status&limit=1',
    'patient_last_visits?select=patient_id&limit=1',
    'posts?select=id,link_url,network&limit=1',
  ];
  for (const probe of probes) {
    let res;
    try {
      res = await api(probe);
    } catch (error) {
      return { ok: false, reason: `no responde (${error.cause?.code || error.message})` };
    }
    if (res.status === 401 || res.status === 403) return { ok: false, reason: 'clave' };
    if (!res.ok) return { ok: false, reason: 'tablas', detail: `${probe.split('?')[0]}: ${res.body?.message ?? res.status}` };
  }
  return { ok: true };
}

/** Ejecuta schema.sql con la API de administración de Supabase (requiere un token personal). */
async function runSchemaWithToken(ref, token) {
  const res = await fetch(`https://api.supabase.com/v1/projects/${ref}/database/query`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ query: readFileSync(SCHEMA, 'utf8') }),
  });
  if (res.status === 401 || res.status === 403) {
    throw new Error('Tu SUPABASE_ACCESS_TOKEN no sirve (caducó, se revocó o es de otra cuenta).');
  }
  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new Error(`Supabase no ejecutó el SQL (${res.status}): ${text.slice(0, 300)}`);
  }
}

/** Plan B sin token: copia el SQL, abre el editor de Supabase y espera a que el usuario lo ejecute. */
async function runSchemaByHand(ref) {
  const copied = copyToClipboard(SCHEMA);
  console.log(`  ${copied ? c.ok('Copié supabase/schema.sql al portapapeles.') : `Copia el contenido de ${SCHEMA}`}`);
  openUrl(`https://supabase.com/dashboard/project/${ref}/sql/new`);
  console.log('  Se abrió el editor SQL de Supabase: pega (Ctrl+V) y pulsa Run.');
  console.log('  Si Supabase avisa de una "destructive operation", confirma con "Run this query"');
  console.log(c.dim('  (solo borra y vuelve a crear disparadores y permisos; no toca datos).'));
  console.log(c.dim('  Para que la próxima vez se haga solo, crea un token en https://supabase.com/dashboard/account/tokens'));
  console.log(c.dim('  y añádelo a .env.local como SUPABASE_ACCESS_TOKEN=…'));
  await ask('Pulsa Enter cuando Supabase diga "Success"');
}

// ---------------------------------------------------------------------------

async function main() {
  console.log(c.bold('\nGYNE-AC · Configurar el sistema del consultorio (Supabase + Vercel)'));
  if (DRY) console.log(c.warn('Modo prueba: no se cambia nada.'));

  // 1. Claves --------------------------------------------------------------
  step(1, 'Claves de Supabase (.env.local)');
  const entries = readEnvFile(ENV_FILE);
  let supabaseUrl = pick(entries, 'NEXT_PUBLIC_SUPABASE_URL').replace(/\/+$/, '');
  let serviceKey = pick(entries, 'SUPABASE_SERVICE_ROLE_KEY');
  const anonKey = pick(entries, 'NEXT_PUBLIC_SUPABASE_ANON_KEY');
  let authSecret = pick(entries, 'AUTH_SECRET');
  // El de .env.local (de este proyecto) manda sobre el que haya en las variables de Windows.
  const accessToken = pick(entries, 'SUPABASE_ACCESS_TOKEN') || process.env.SUPABASE_ACCESS_TOKEN;

  const URL_RE = /^https:\/\/[a-z0-9]{10,}\.supabase\.co$/;
  if (supabaseUrl && !URL_RE.test(supabaseUrl)) {
    console.log(c.warn(`  La URL de .env.local no parece de Supabase: ${supabaseUrl}`));
    supabaseUrl = '';
  }
  if (!supabaseUrl || !serviceKey) console.log(c.dim('  Están en Supabase > tu proyecto > Project Settings > API Keys / Data API.'));
  while (!URL_RE.test(supabaseUrl)) {
    supabaseUrl = (await ask('URL del proyecto (https://xxxx.supabase.co)')).replace(/\/+$/, '');
    if (!URL_RE.test(supabaseUrl)) console.log(c.warn('  Debe verse así: https://abcdefghijklmnop.supabase.co'));
  }
  while (!serviceKey) serviceKey = await ask('Clave secret / service_role (no se muestra)', { secret: true });
  if (serviceKey.startsWith('sb_publishable_')) fail('Esa es la clave pública (publishable). Copia la "secret" (sb_secret_…) o la service_role.');
  const ref = new URL(supabaseUrl).hostname.split('.')[0];
  done(`Proyecto ${ref}, clave secreta encontrada`);

  // 2. Tablas ---------------------------------------------------------------
  step(2, 'Base de datos');
  const api = restClient(supabaseUrl, serviceKey);
  let status = await schemaStatus(api);
  if (!status.ok && status.reason === 'clave') fail('Supabase rechazó la clave. Copia la "secret" (o service_role), no la pública.');
  if (!status.ok && status.reason !== 'tablas') fail(`Supabase ${status.reason}.`);

  if (!status.ok) {
    console.log(`  Faltan tablas o columnas ${c.dim(`(${status.detail})`)}`);
    if (DRY) {
      console.log(c.dim(`  (prueba) se ejecutaría supabase/schema.sql ${accessToken ? 'con tu token' : 'pegándolo en el editor SQL'}`));
    } else {
      let ranWithToken = false;
      if (accessToken) {
        console.log('  Ejecutando supabase/schema.sql con tu token de Supabase…');
        try {
          await runSchemaWithToken(ref, accessToken);
          ranWithToken = true;
          await sleep(3000); // la API REST recarga el esquema
        } catch (error) {
          console.log(c.warn(`  ${error.message} Sigo con el editor SQL.`));
        }
      }
      if (!ranWithToken) await runSchemaByHand(ref);
    }
    if (!DRY) {
      for (let i = 0; i < 5 && !(status = await schemaStatus(api)).ok; i++) await sleep(2000);
      if (!status.ok) fail(`La base todavía no está lista (${status.detail ?? status.reason}). Revisa el SQL y vuelve a ejecutar npm run configurar.`);
    }
  }
  done(status.ok ? 'Tablas, vistas, almacenamiento y seguridad (RLS) listos' : 'Se crearían las tablas');

  // 3. Usuario del doctor y .env.local ---------------------------------------
  step(3, 'Usuario del panel (/admin)');
  const email = (pick(entries, 'ADMIN_EMAIL') || DEFAULT_ADMIN.email).trim().toLowerCase();
  const name = pick(entries, 'ADMIN_NAME') || DEFAULT_ADMIN.name;
  const existing = status.ok ? await api(`staff_users?select=id&email=eq.${encodeURIComponent(email)}`) : { body: [] };
  const exists = Array.isArray(existing.body) && existing.body.length > 0;

  if (exists && !CHANGE_PASSWORD) {
    done(`${email} ya existe (para cambiarle la contraseña: npm run configurar -- --clave)`);
  } else {
    let password = pick(entries, 'ADMIN_PASSWORD');
    if (password && passwordProblem(password)) {
      console.log(c.warn(`  ADMIN_PASSWORD de .env.local no sirve: ${passwordProblem(password)}`));
      password = '';
    }
    if (password) console.log(c.dim('  Uso ADMIN_PASSWORD de .env.local (se guarda solo su hash).'));
    while (!password) {
      const first = await ask(`Contraseña para ${email} (no se muestra)`, { secret: true });
      const problem = passwordProblem(first);
      if (problem) {
        console.log(c.warn(`  ${problem}`));
        continue;
      }
      if ((await ask('Repítela', { secret: true })) !== first) {
        console.log(c.warn('  No coinciden. Otra vez.'));
        continue;
      }
      password = first;
    }
    if (DRY) {
      console.log(c.dim(`  (prueba) se ${exists ? 'actualizaría' : 'crearía'} ${email}`));
    } else {
      const res = await api('staff_users?on_conflict=email', {
        method: 'POST',
        headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
        // El primer usuario es el administrador; a uno que ya existe no se le cambia el rol
        body: JSON.stringify({
          email,
          name,
          ...(exists ? {} : { role: 'admin' }),
          active: true,
          must_change_password: false,
          password_hash: await hashPassword(password),
        }),
      });
      if (!res.ok) fail(`No se pudo guardar el usuario (${res.status}): ${res.body?.message ?? ''}`);
      done(`${exists ? 'Contraseña actualizada' : 'Usuario creado'}: ${email}`);
    }
  }

  if (!authSecret || authSecret.length < 32) authSecret = randomBytes(32).toString('base64url');
  const localValues = {
    NEXT_PUBLIC_SUPABASE_URL: supabaseUrl,
    SUPABASE_SERVICE_ROLE_KEY: serviceKey,
    NEXT_PUBLIC_SUPABASE_ANON_KEY: anonKey,
    AUTH_SECRET: authSecret,
  };
  const written = Object.keys(localValues).filter((k) => localValues[k]);
  if (DRY) {
    console.log(c.dim(`  (prueba) .env.local quedaría con nombres oficiales: ${written.join(', ')}`));
  } else {
    writeEnvFile(ENV_FILE, entries, localValues);
    done(`.env.local con nombres oficiales (${written.join(', ')}); copia anterior en .env.local.bak`);
  }

  if (NO_VERCEL) {
    console.log(`\n${c.ok('Listo.')} Pruébalo en tu PC: ${c.bold('npm run dev')} y abre http://localhost:3000/admin`);
    rl.close();
    return;
  }

  // 4. Vercel ---------------------------------------------------------------
  step(4, 'Vercel: variables y despliegue');
  // Vercel publica lo que hay en GitHub (main): si el panel no está subido, no tiene sentido reconstruir.
  const sha = git(['rev-parse', 'HEAD']);
  const notPushed =
    git(['rev-parse', '--abbrev-ref', 'HEAD']) !== 'main' ||
    git(['status', '--porcelain', '--', 'src', 'supabase', 'package.json', 'next.config.js']) !== '' ||
    git(['rev-list', '--count', '@{u}..HEAD']) !== '0';
  if (notPushed) {
    const text = 'Los cambios no están subidos a GitHub (rama main). La base y el usuario ya quedaron listos: sube los cambios y vuelve a ejecutar npm run configurar.';
    if (!DRY) fail(text);
    console.log(c.warn(`  ${text}`));
  }
  const who = run('vercel', ['whoami']);
  if (who.code !== 0) fail('No hay sesión en el CLI de Vercel. Ejecuta: vercel login   (o usa: npm run configurar -- --sin-vercel)');
  if (!existsSync(join(ROOT, '.vercel', 'project.json'))) {
    const link = run('vercel', ['link', '--yes', '--project', PROJECT]);
    if (link.code !== 0) fail(`No se pudo enlazar el proyecto ${PROJECT}:\n${link.err}`);
  }
  done(`Sesión ${who.out.split('\n').pop()}, proyecto ${PROJECT}`);

  const siteUrl = (pick(entries, 'NEXT_PUBLIC_SITE_URL') || DEFAULT_SITE).replace(/\/+$/, '');
  const optional = [
    'NEXT_PUBLIC_GA_ID',
    'GOOGLE_REVIEW_URL',
    'NEXT_PUBLIC_GSC_TOKEN',
    'NEXT_PUBLIC_DOCTOR_REGISTRO',
    'SRI_RUC',
    'SRI_RAZON_SOCIAL',
    'SRI_ESTABLECIMIENTO',
    'SRI_PUNTO_EMISION',
    'SRI_AMBIENTE',
  ];
  const vars = [
    { name: 'NEXT_PUBLIC_SUPABASE_URL', value: supabaseUrl, sensitive: false },
    { name: 'SUPABASE_SERVICE_ROLE_KEY', value: serviceKey, sensitive: true },
    { name: 'AUTH_SECRET', value: authSecret, sensitive: true },
    { name: 'NEXT_PUBLIC_SITE_URL', value: siteUrl, sensitive: false },
    ...optional.map((key) => ({ name: key, value: pick(entries, key), sensitive: false })).filter((v) => v.value),
  ];
  for (const v of vars) {
    const envArgs = ['env', 'add', v.name, '--environment', 'production,preview', '--yes', '--force', v.sensitive ? '--sensitive' : '--no-sensitive'];
    if (DRY) {
      console.log(c.dim(`  (prueba) vercel ${envArgs.join(' ')}  ← ${v.sensitive ? '••••' : v.value}`));
      continue;
    }
    const res = run('vercel', envArgs, { input: v.value });
    if (res.code !== 0) fail(`No se pudo guardar ${v.name}:\n${res.err || res.out}`);
    done(v.name);
  }
  // La clave única del panel anterior ya no se usa
  if (!DRY) run('vercel', ['env', 'rm', 'ADMIN_API_KEY', '--yes']);

  const latest = DRY ? productionDeployments()[0]?.url : await deploymentOf(sha);
  if (!latest) fail(`No encontré en Vercel el despliegue de ${sha.slice(0, 7)}. Revisa que se haya subido a main.`);
  if (DRY) {
    console.log(c.dim(`  (prueba) vercel redeploy ${latest} --environment production`));
  } else {
    console.log(`  Reconstruyendo ${latest} con las variables nuevas (1-2 min)…`);
    const redeploy = run('vercel', ['redeploy', latest, '--environment', 'production'], { capture: false });
    if (redeploy.code !== 0) fail('El despliegue falló. Revisa los logs en Vercel.');
  }

  // 5. Comprobación ---------------------------------------------------------
  step(5, 'Comprobando la web publicada');
  if (DRY) {
    console.log(c.dim(`  (prueba) GET ${siteUrl}/api/services, /reservar y /admin/login`));
  } else {
    for (const path of ['/api/services', '/reservar', '/admin/login']) {
      const code = await fetch(`${siteUrl}${path}`, { redirect: 'manual' }).then((r) => r.status).catch(() => 0);
      console.log(`  ${code === 200 ? c.ok('✓') : c.err('✗')} ${siteUrl}${path} → ${code}`);
    }
  }

  console.log(`\n${c.ok('Listo.')} Panel del doctor: ${c.bold(`${siteUrl}/admin`)} (usuario ${email})`);
  rl.close();
}

main().catch((error) => {
  rl.close();
  fail(error.message);
});
