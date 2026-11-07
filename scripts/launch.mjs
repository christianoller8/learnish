// Launcher logic of LEARNISH.bat (ARCHITECTURE §9.2): installs dependencies, builds the client when it
// is out of date, starts the server and opens the browser. The helpers are exported for the tests.
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve, win32 } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { APP_VERSION } from '../server/src/config.js';

export const MIN_NODE = [22, 12];
export const DEFAULT_PORT = 5317;

export const MESSAGES = {
  header: `LEARNISH ${APP_VERSION.split('.').slice(0, 2).join('.')} · tu entrenador del B2 First`,
  nodeTooOld: (version) => `Necesitas Node 22.12 o superior (tienes ${version}).`,
  alreadyRunning: 'LEARNISH ya estaba abierto. Te lo enseño en el navegador.',
  waitingToStart: 'LEARNISH se está abriendo en otra ventana: espero a que termine de arrancar…',
  openingApp: 'Abriendo Learnish en su propia ventana…',
  noEdge: 'No encuentro Microsoft Edge: lo abro en tu navegador.',
  installing: 'Instalando dependencias (solo la primera vez; puede tardar unos minutos)…',
  building: 'Preparando la app…',
  holderSilent: 'LEARNISH parece estar abierto con estos datos, pero no responde. Puede que haya otra ventana de LEARNISH abierta: ciérrala e inténtalo de nuevo. Si no hay ninguna, borra el archivo data\\learnish.lock y vuelve a abrir LEARNISH.',
  portBusy: (port) => `El puerto ${port} lo está usando otro programa. Ciérralo o arranca LEARNISH con otro puerto: abre una consola en esta carpeta y escribe \`set LEARNISH_PORT=5320\` y después \`LEARNISH.bat\`.`,
  database: (questions) => `Base de datos al día · ${questions} preguntas cargadas`,
  contentWarning: (count) => `Aviso: ${count} problemas en el contenido. Revisa Ajustes o ejecuta npm run validate:content.`,
  ready: (url, dataDir) => `✔ LEARNISH está en marcha en ${url}\n  Deja esta ventana abierta mientras estudias. Para cerrar, cierra la ventana o pulsa Ctrl+C.\n  Tus datos están en ${dataDir}.`,
  bye: 'Hasta pronto. Tu progreso está guardado.',
};

/** What the server says while it runs: problems reach the console, routine notes stay quiet. */
export const launcherLog = Object.freeze({
  info: () => {},
  warn: (message) => console.warn(message),
  error: (message) => console.error(message),
});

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

/** How long to wait for an instance that is still starting: a little over the lock's starting grace (3 minutes). */
export const WAIT_ATTEMPTS = 360;

/**
 * After `LEARNISH_ALREADY_RUNNING`: the other instance may still be starting (backup, migration), so wait for it to answer
 * (about 3 minutes by default). `onWaiting` is called once, the first time it does not answer.
 * @returns {Promise<boolean>} whether it answered
 */
export async function waitForInstance(port, { isRunning = isLearnishRunning, sleep = (ms) => new Promise((done) => setTimeout(done, ms)), attempts = WAIT_ATTEMPTS, intervalMs = 500, onWaiting } = {}) {
  let announced = false;
  for (let i = 0; i < attempts; i += 1) {
    if (await isRunning(port)) return true;
    if (!announced) {
      announced = true;
      onWaiting?.();
    }
    await sleep(intervalMs);
  }
  return isRunning(port);
}

/** Command that opens a URL in the default browser. */
export function browserCommand(platform, url) {
  if (platform === 'win32') return { command: 'cmd', args: ['/c', 'start', '""', url], options: { windowsVerbatimArguments: true } };
  if (platform === 'darwin') return { command: 'open', args: [url], options: {} };
  return { command: 'xdg-open', args: [url], options: {} };
}

/**
 * Microsoft Edge in its standard places, or null (R1). The order is: Program Files (x86), Program Files, local app data.
 * @param {{ env?: Record<string, string|undefined>, existsSync?: (path: string) => boolean }} [options]
 */
export function findEdge({ env = process.env, existsSync: exists = existsSync } = {}) {
  const tail = ['Microsoft', 'Edge', 'Application', 'msedge.exe'];
  const candidates = [env['ProgramFiles(x86)'], env.ProgramFiles, env.LOCALAPPDATA].filter(Boolean).map((base) => win32.join(base, ...tail));
  return candidates.find((candidate) => exists(candidate)) ?? null;
}

/**
 * Command that opens Learnish: an Edge window without address bar (`--app`) on Windows when Edge is there and `mode` is
 * not `browser`; the default browser in any other case (R1).
 * @param {string} platform
 * @param {string} url
 * @param {{ edgePath?: string|null, mode?: 'app'|'browser' }} [options]
 */
export function appWindowCommand(platform, url, { edgePath = null, mode = 'app' } = {}) {
  if (platform === 'win32' && edgePath && mode !== 'browser') return { command: edgePath, args: [`--app=${url}`, '--window-size=1360,900'] };
  return browserCommand(platform, url);
}

function launch(spawnFn, { command, args, options }, onError) {
  try {
    const child = spawnFn(command, args, { ...(options ?? {}), stdio: 'ignore', detached: true });
    child.on?.('error', onError);
    child.unref?.();
  } catch (error) {
    onError(error);
  }
}

/**
 * Opens Learnish in its own Edge window, or in the default browser (R1). `LEARNISH_NO_BROWSER=1` opens nothing and
 * `LEARNISH_OPEN=browser` skips Edge. If Edge cannot be started the default browser takes over. Never throws:
 * opening a window is a courtesy, the address is printed anyway.
 * @returns {{ command: string, args: string[] } | null} what was tried first
 */
export function openLearnish(url, { env = process.env, platform = process.platform, existsSync: exists = existsSync, spawnFn = spawn, log = console.log, edgeEnv = env } = {}) {
  if (env.LEARNISH_NO_BROWSER === '1') return null;
  const mode = env.LEARNISH_OPEN === 'browser' ? 'browser' : 'app';
  const edgePath = platform === 'win32' && mode === 'app' ? findEdge({ env: edgeEnv, existsSync: exists }) : null;
  if (platform === 'win32' && mode === 'app') log(edgePath ? MESSAGES.openingApp : MESSAGES.noEdge);

  const fallback = () => launch(spawnFn, browserCommand(platform, url), () => {});
  const first = appWindowCommand(platform, url, { edgePath, mode });
  launch(spawnFn, first, () => {
    if (first.command === edgePath) {
      log(MESSAGES.noEdge);
      fallback();
    }
  });
  return first;
}

function runNpm(args, cwd) {
  // A single command string (the arguments are fixed and internal): passing an args array together with
  // `shell: true` makes Node print the DEP0190 warning in the user's console.
  const result = spawnSync(`npm ${args.join(' ')}`, { cwd, stdio: 'inherit', shell: true });
  if (result.status !== 0) throw new Error(`npm ${args.join(' ')} ha fallado.`);
}

/**
 * @param {Record<string, string|undefined>} [env]
 * @param {{ isRunning?: typeof isLearnishRunning, installNeeded?: typeof needsInstall, buildNeeded?: typeof needsBuild,
 *   loadServer?: (root: string) => Promise<{ startServer: Function }>, wait?: typeof waitForInstance, open?: typeof openLearnish }} [deps] seams for the tests
 */
export async function main(env = process.env, deps = {}) {
  const {
    isRunning = isLearnishRunning, installNeeded = needsInstall, buildNeeded = needsBuild, wait = waitForInstance, open = openLearnish,
    loadServer = (dir) => import(pathToFileURL(join(dir, 'server', 'src', 'main.js')).href),
  } = deps;
  const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
  console.log(`\n  ${MESSAGES.header}\n`);

  if (!checkNodeVersion(process.versions.node)) {
    console.error(MESSAGES.nodeTooOld(process.versions.node));
    return 1;
  }
  const port = portFromEnv(env);

  if (await isRunning(port)) {
    console.log(MESSAGES.alreadyRunning);
    open(`http://127.0.0.1:${port}`, { env });
    return 0;
  }
  if (installNeeded(root)) {
    console.log(MESSAGES.installing);
    runNpm(['install', '--no-audit', '--no-fund'], root);
  }
  if (buildNeeded(root)) {
    console.log(MESSAGES.building);
    runNpm(['run', 'build'], root);
    writeFileSync(join(root, 'client', 'dist', '.build-stamp'), new Date().toISOString());
  }

  const { startServer } = await loadServer(root);
  let server;
  try {
    server = await startServer({ port, log: launcherLog });
  } catch (error) {
    if (error?.code === 'LEARNISH_ALREADY_RUNNING') {
      // A double click: the first instance is still starting. Wait for it on ITS port (it may differ from ours), then show it.
      const holderPort = error.port ?? port;
      console.log(MESSAGES.alreadyRunning);
      if (!(await wait(holderPort, { onWaiting: () => console.log(MESSAGES.waitingToStart) }))) {
        console.error(MESSAGES.holderSilent);
        return 1;
      }
      open(`http://127.0.0.1:${holderPort}`, { env });
      return 0;
    }
    if (error?.code === 'EADDRINUSE') {
      console.error(MESSAGES.portBusy(port));
      return 1;
    }
    throw error;
  }
  console.log(MESSAGES.database(server.report.counts?.questions ?? 0));
  if (server.contentReport.errorCount > 0) console.log(MESSAGES.contentWarning(server.contentReport.errorCount));

  const url = server.bridge?.url ?? server.url;
  openLearnish(url, { env });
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
