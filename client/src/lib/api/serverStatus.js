/**
 * Server reachability store. The API client reports network failures here; `ServerDownScreen` reads it.
 * A tiny external store so the API layer needs no React.
 */
export function createServerStatus() {
  let down = false;
  const listeners = new Set();
  const set = (next) => {
    if (next === down) return;
    down = next;
    listeners.forEach((l) => l());
  };
  return {
    reportDown: () => set(true),
    reportUp: () => set(false),
    isDown: () => down,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}

/** The app-wide status. */
export const serverStatus = createServerStatus();
