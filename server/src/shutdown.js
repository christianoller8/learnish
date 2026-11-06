// Graceful shutdown shared by the server entry point and the launcher.
// Closing the console window (the documented way to stop on Windows) sends SIGHUP, and Ctrl+Break sends
// SIGBREAK; both must close the server and the database exactly like Ctrl+C does.

export const SHUTDOWN_SIGNALS = ['SIGINT', 'SIGTERM', 'SIGHUP', 'SIGBREAK'];

/**
 * Closes once, whatever the number of signals received, then exits with code 0.
 * @param {{ close: () => Promise<void>|void, proc?: NodeJS.EventEmitter & { exit?: (code: number) => void }, exit?: (code: number) => void, onStop?: () => void }} options
 * @returns {() => void} the idempotent stop function
 */
export function installShutdown({ close, proc = process, exit = (code) => proc.exit(code), onStop }) {
  let stopping = false;
  const stop = () => {
    if (stopping) return;
    stopping = true;
    onStop?.();
    Promise.resolve().then(close).finally(() => exit(0));
  };
  for (const signal of SHUTDOWN_SIGNALS) proc.on(signal, stop);
  return stop;
}
