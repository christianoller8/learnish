// Launcher logic of LEARNISH.bat (ARCHITECTURE §9.2): installs dependencies, builds the client when it
// is out of date, starts the server and opens the browser. The helpers are exported for the tests.
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const MIN_NODE = [22, 12];
export const DEFAULT_PORT = 5317;

export const MESSAGES = {
  header: 'LEARNISH 2.0 · tu entrenador del B2 First',
  nodeTooOld: (version) => `Necesitas Node 22.12 o superior (tienes ${version}).`,
  alreadyRunning: 'LEARNISH ya estaba abierto. Te lo enseño en el navegador.',
  installing: 'Instalando dependencias (solo la primera vez; puede tardar unos minutos)…',
  building: 'Preparando la app…',
  portBusy: (port) => `El puerto ${port} lo está usando otro programa. Ciérralo o arranca LEARNISH con otro puerto: abre una consola en esta carpeta y escribe \`set LEARNISH_PORT=5320\` y después \`LEARNISH.bat\`.`,
  database: (questions) => `Base de datos al día · ${questions} preguntas cargadas`,
  contentWarning: (count) => `Aviso: ${count} problemas en el contenido. Revisa Ajustes o ejecuta npm run validate:content.`,
  ready: (url, dataDir) => `✔ LEARNISH está en marcha en ${url}\n  Deja esta ventana abierta mientras estudias. Para cerrar, cierra la ventana o pulsa Ctrl+C.\n  Tus datos están en ${dataDir}.`,
  bye: 'Hasta pronto. Tu progreso está guardado.',
};

/** Port from LEARNISH_PORT; an empty value means the default (same rule as server/src/config.js). */
export function portFromEnv(env) {
  return env.LEARNISH_PORT ? Number(env.LEARNISH_PORT) : DEFAULT_PORT;
}

/** True when `version` ('24.16.0' or 'v24.16.0') is at least `minimum`. */
export function checkNodeVersion(version, minimum = MIN_NODE) {
  const [major, minor] = String(version).replace(/^v/, '').split('.').map(Number);
  return major > minimum[0] || (major === minimum[0] && minor >= minimum[1]);
}

const mtime = (path) => statSync(path).mtimeMs;

/** Newest modification time under a file or folder (0 when it does not exist). */
export function newestMtime(path, fs = { existsSync, readdirSync, statSync }) {
  if (!fs.existsSync(path)) return 0;
  const stat = fs.statSync(path);
  if (!stat.isDirectory()) return stat.mtimeMs;
  let newest = 0; // folder times are ignored: only the files decide
  for (const name of fs.readdirSync(path)) {
    if (name === 'node_modules') continue;
    newest = Math.max(newest, newestMtime(join(path, name), fs));
  }
  return newest;
}

/** Dependencies are missing or package-lock.json is newer than the install. */
export function needsInstall(root) {
  const installed = join(root, 'node_modules', '.package-lock.json');
  if (!existsSync(installed)) return true;
  const lock = join(root, 'package-lock.json');
  return existsSync(lock) && mtime(lock) > mtime(installed);
}

export const CLIENT_SOURCES = ['src', 'public', 'index.html', 'vite.config.js', 'package.json'];

/** The client is not built, or something it is built from changed after the last build. */
export function needsBuild(root) {
  const dist = join(root, 'client', 'dist');
  if (!existsSync(join(dist, 'index.html'))) return true;
  const stamp = join(dist, '.build-stamp');
  if (!existsSync(stamp)) return true;
  const built = mtime(stamp);
  return CLIENT_SOURCES.some((entry) => newestMtime(join(root, 'client', entry)) > built);
}

/** Whether a LEARNISH server already answers on this port (1 second limit). */
export async function isLearnishRunning(port, fetchImpl = fetch, timeoutMs = 1000) {
  try {
    const response = await fetchImpl(`http://127.0.0.1:${port}/api/health`, { signal: AbortSignal.timeout(timeoutMs) });
    if (!response.ok) return false;
    return (await response.json())?.app === 'learnish';
  } catch {
    return false;
  }
}

/** Command that opens a URL in the default browser. */
export function browserCommand(platform, url) {
  if (platform === 'win32') return { command: 'cmd', args: ['/c', 'start', '""', url], options: { windowsVerbatimArguments: true } };
  if (platform === 'darwin') return { command: 'open', args: [url], options: {} };
  return { command: 'xdg-open', args: [url], options: {} };
}

function openBrowser(url) {
  const { command, args, options } = browserCommand(process.platform, url);
  try {
    spawn(command, args, { ...options, stdio: 'ignore', detached: true }).unref();
  } catch {
    // Opening the browser is a courtesy: the URL is printed anyway.
  }
}

function runNpm(args, cwd) {
  // A single command string (the arguments are fixed and internal): passing an args array together with
  // `shell: true` makes Node print the DEP0190 warning in the user's console.
  const result = spawnSync(`npm ${args.join(' ')}`, { cwd, stdio: 'inherit', shell: true });
  if (result.status !== 0) throw new Error(`npm ${args.join(' ')} ha fallado.`);
}

export async function main(env = process.env) {
  const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
  console.log(`\n  ${MESSAGES.header}\n`);

  if (!checkNodeVersion(process.versions.node)) {
    console.error(MESSAGES.nodeTooOld(process.versions.node));
    return 1;
  }
  const port = portFromEnv(env);
  const noBrowser = env.LEARNISH_NO_BROWSER === '1';

  if (await isLearnishRunning(port)) {
    console.log(MESSAGES.alreadyRunning);
    if (!noBrowser) openBrowser(`http://127.0.0.1:${port}`);
    return 0;
  }
  if (needsInstall(root)) {
    console.log(MESSAGES.installing);
    runNpm(['install', '--no-audit', '--no-fund'], root);
  }
  if (needsBuild(root)) {
    console.log(MESSAGES.building);
    runNpm(['run', 'build'], root);
    writeFileSync(join(root, 'client', 'dist', '.build-stamp'), new Date().toISOString());
  }

  const { startServer } = await import(pathToFileURL(join(root, 'server', 'src', 'main.js')).href);
  let server;
  try {
    server = await startServer({ port, log: { info: () => {}, warn: () => {}, error: () => {} } });
  } catch (error) {
    if (error?.code === 'EADDRINUSE') {
      console.error(MESSAGES.portBusy(port));
      return 1;
    }
    throw error;
  }
  console.log(MESSAGES.database(server.report.counts?.questions ?? 0));
  if (server.contentReport.errorCount > 0) console.log(MESSAGES.contentWarning(server.contentReport.errorCount));

  const url = server.bridge?.url ?? server.url;
  if (!noBrowser) openBrowser(url);
  console.log(`\n${MESSAGES.ready(server.url, server.config.dataDir)}\n`);

  const { installShutdown } = await import(pathToFileURL(join(root, 'server', 'src', 'shutdown.js')).href);
  installShutdown({ close: () => server.close(), onStop: () => console.log(`\n${MESSAGES.bye}`) });
  return null;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().then(
    (code) => {
      if (code !== null) process.exit(code);
    },
    (error) => {
      console.error(error instanceof Error ? error.message : error);
      process.exit(1);
    },
  );
}
