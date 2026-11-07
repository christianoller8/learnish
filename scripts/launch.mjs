// Launcher logic of LEARNISH.bat (ARCHITECTURE §9.2): installs dependencies, builds the client when it
// is out of date, starts the server and opens the browser. The helpers are exported for the tests.
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve, win32 } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { APP_VERSION, loadConfig } from '../server/src/config.js';
import { inspectInstanceLock } from '../server/src/instance-lock.js';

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
  lockUnreadable: 'No se ha podido leer el archivo data\\learnish.lock (puede que lo esté bloqueando un antivirus). Cierra las demás ventanas de LEARNISH e inténtalo de nuevo. Solo si no hay ninguna abierta, borra ese archivo y vuelve a abrir LEARNISH.',
  lockNotWritable: 'No se ha podido escribir en la carpeta data. Revisa sus permisos y comprueba si LEARNISH está abierto con otro usuario de Windows.',
  lockBusy: 'No se ha podido usar el archivo data\\learnish.lock: Windows o el antivirus pueden estar reteniéndolo, o puede faltar permiso en la carpeta data. Espera un momento y vuelve a abrir LEARNISH. Si sigue pasando, revisa los permisos de la carpeta data y, solo si no hay ninguna ventana de LEARNISH abierta, borra data\\learnish.lock.',
  lockFailed: (code) => `No se ha podido usar data\\learnish.lock (${code ?? 'error desconocido'}).${code === 'ENOSPC' ? ' Comprueba que queda espacio libre en el disco y que la carpeta data es accesible, y vuelve a abrir LEARNISH.' : ' Comprueba que la carpeta data es accesible y vuelve a abrir LEARNISH.'}`,
  restartsExhausted: 'No se ha podido tomar el archivo data\\learnish.lock. Si hay una ventana de LEARNISH abierta, usa esa. Si no hay ninguna abierta, cierra todo, borra ese archivo y vuelve a abrir LEARNISH.',
  waitTimeout: 'LEARNISH lleva mucho tiempo sin responder: otra ventana o un proceso de LEARNISH sigue usando data\\learnish.lock. Si hay una ventana de LEARNISH abierta, espera a que termine o ciérrala e inténtalo de nuevo. Solo si no hay ninguna ventana de LEARNISH abierta, cierra los procesos de LEARNISH que queden (Administrador de tareas, «Node.js»), borra data\\learnish.lock y vuelve a abrir LEARNISH.',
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

/** Hard cap of the wait for an instance that is still starting (a first boot with a big backup or migration can be slow). */
export const MAX_WAIT_MS = 600_000;
/** Consecutive unreadable lock reads (500 ms apart) before the launcher stops and says so. */
export const UNREADABLE_ATTEMPTS = 5;
/** How many times the launcher starts the server again after the holder disappeared, before it stops guessing. */
export const MAX_START_ATTEMPTS = 5;
/** Pause before each of those restarts (growing), so a transient hold (antivirus) can clear. */
export const RESTART_PAUSES_MS = [500, 1000, 2000, 4000];

/**
 * After `LEARNISH_ALREADY_RUNNING`: look at the lock every interval instead of waiting blindly.
 * - the holder answers health: `running` (on the port it answers on);
 * - the lock is free or stale (the holder died): `free`, the launcher starts the server by itself;
 * - the holder is starting or alive: keep waiting, as long as it keeps refreshing, until `deadline` (`timeout`; by default
 *   MAX_WAIT_MS from now: the launcher passes ONE deadline for all its restarts);
 * - the lock cannot be read several times in a row: `unreadable`.
 * `onWaiting` is called once, the first time it has to wait.
 * @param {number} port the port to look at first; it follows the port the holder writes in its lock
 * @param {{ dataDir?: string, lockPort?: number, deadline?: number, isRunning?: typeof isLearnishRunning, inspect?: typeof inspectInstanceLock,
 *   inspectLock?: () => Promise<{ state: string, port?: number }>, sleep?: (ms: number) => Promise<void>,
 *   now?: () => number, intervalMs?: number, maxWaitMs?: number, unreadableAttempts?: number, onWaiting?: () => void }} [options]
 *   `lockPort` is the launcher's configured port, the one a start judges the lock with (default: `port`); `deadline` is an absolute time
 * @returns {Promise<{ outcome: 'running', port: number } | { outcome: 'free' | 'unreadable' | 'timeout' }>}
 */
export async function waitForInstance(port, {
  dataDir, lockPort = port, deadline, isRunning = isLearnishRunning, inspect = inspectInstanceLock,
  inspectLock = () => inspect(dataDir, { port: lockPort }), sleep = (ms) => new Promise((done) => setTimeout(done, ms)),
  now = Date.now, intervalMs = 500, maxWaitMs = MAX_WAIT_MS, unreadableAttempts = UNREADABLE_ATTEMPTS, onWaiting,
} = {}) {
  const limit = deadline ?? now() + maxWaitMs;
  let current = port;
  let announced = false;
  let unreadable = 0;
  for (;;) {
    if (await isRunning(current)) return { outcome: 'running', port: current };
    const lock = await inspectLock();
    if (lock.state === 'free' || lock.state === 'stale') return { outcome: 'free' };
    if (lock.state === 'unreadable') {
      unreadable += 1;
      if (unreadable >= unreadableAttempts) return { outcome: 'unreadable' };
    } else {
      unreadable = 0;
      if (Number.isInteger(lock.port) && lock.port > 0) current = lock.port; // the holder may have moved to another port after its boot
      if (!announced) {
        announced = true;
        onWaiting?.();
      }
    }
    if (now() >= limit) return { outcome: 'timeout' };
    await sleep(intervalMs);
  }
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
 *   loadServer?: (root: string) => Promise<{ startServer: Function }>, wait?: typeof waitForInstance, open?: typeof openLearnish,
 *   shutdown?: (options: { close: () => Promise<void>, onStop: () => void }) => void, sleep?: (ms: number) => Promise<void>, now?: () => number }} [deps] seams for the tests
 */
export async function main(env = process.env, deps = {}) {
  const {
    isRunning = isLearnishRunning, installNeeded = needsInstall, buildNeeded = needsBuild, wait = waitForInstance, open = openLearnish, shutdown,
    sleep = (ms) => new Promise((done) => setTimeout(done, ms)), now = Date.now,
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
  let waitingSaid = false;
  let deadline; // ONE for the whole loop: each wait must not get its own ten minutes
  for (let starts = 1; !server; starts += 1) {
    try {
      server = await startServer({ port, log: launcherLog });
    } catch (error) {
      if (error?.code === 'LEARNISH_ALREADY_RUNNING') {
        // A double click: the first instance is still starting. Watch its lock (and its port, which may differ from ours) until it
        // answers, dies (then we start ourselves) or stops giving signs of life.
        // On the last attempt it still looks once more: a genuine LEARNISH may have started behind the lock meanwhile.
        deadline ??= now() + MAX_WAIT_MS;
        const holderPort = error.port ?? port;
        const result = await wait(holderPort, {
          dataDir: loadConfig({}, env).dataDir,
          lockPort: port,
          deadline,
          onWaiting: () => {
            if (!waitingSaid) console.log(MESSAGES.waitingToStart);
            waitingSaid = true;
          },
        });
        if (result.outcome === 'running') {
          console.log(MESSAGES.alreadyRunning);
          open(`http://127.0.0.1:${result.port}`, { env });
          return 0;
        }
        if (result.outcome === 'free') {
          if (starts >= MAX_START_ATTEMPTS) {
            // Every restart found the lock taken but nobody behind it (it inspects as free or stale): no wait ran out, so say so.
            console.error(MESSAGES.restartsExhausted);
            return 1;
          }
          await sleep(RESTART_PAUSES_MS[Math.min(starts, RESTART_PAUSES_MS.length) - 1]); // the holder is gone: a normal first start, after a short pause
          continue;
        }
        console.error(result.outcome === 'unreadable' ? MESSAGES.lockUnreadable : MESSAGES.waitTimeout);
        return 1;
      }
      if (error?.learnishLock) {
        // Each code gets the message of what it can really mean: EPERM/EBUSY is a hold OR missing permissions (Windows reports
        // both that way), EACCES/EROFS are permissions, and anything else is named without guessing a cause.
        if (error.code === 'EPERM' || error.code === 'EBUSY') console.error(MESSAGES.lockBusy);
        else if (error.code === 'EACCES' || error.code === 'EROFS') console.error(MESSAGES.lockNotWritable);
        else console.error(MESSAGES.lockFailed(error.code));
        return 1;
      }
      if (error?.code === 'EADDRINUSE') {
        console.error(MESSAGES.portBusy(port));
        return 1;
      }
      throw error;
    }
  }
  console.log(MESSAGES.database(server.report.counts?.questions ?? 0));
  if (server.contentReport.errorCount > 0) console.log(MESSAGES.contentWarning(server.contentReport.errorCount));

  const url = server.bridge?.url ?? server.url;
  open(url, { env });
  console.log(`\n${MESSAGES.ready(server.url, server.config.dataDir)}\n`);

  const install = shutdown ?? (await import(pathToFileURL(join(root, 'server', 'src', 'shutdown.js')).href)).installShutdown;
  install({ close: () => server.close(), onStop: () => console.log(`\n${MESSAGES.bye}`) });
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
