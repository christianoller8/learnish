/**
 * Toast store: a tiny external store (useSyncExternalStore-friendly) with auto-dismiss that can be
 * paused (hover/focus) and resumed with the remaining time. Visuals live in design/ui/Toast.jsx.
 */

export const TOAST_VISIBLE_MS = 4200;
export const TOAST_LEAVE_MS = 160;
export const TOAST_MAX = 4;

/**
 * @typedef {object} ToastInput
 * @property {'success'|'error'|'info'|'badge'|'streak'|'goal'|'challenge'|'freeze'} [kind]  default "info"
 * @property {string} title
 * @property {string} [body]
 * @property {{ label: string, onClick: () => void }} [action]  e.g. "Reintentar"
 * @property {{ label: string, onClick: () => void }} [secondaryAction]  quieter second button, e.g. "Ahora no"
 * @property {number|null} [duration]  ms visible; null = sticky. Default 4200
 * @property {string} [key]  a toast with the same key replaces the previous one
 * @property {any} [leading]  custom leading node (React element) instead of the kind icon
 * @property {string} [icon]  icon name replacing the kind icon
 * @property {'bronze'|'silver'|'gold'|'holo'} [foil]  paints the icon tile with a foil (badge toasts)
 */
/** @typedef {ToastInput & { id: number, kind: string, leaving: boolean }} Toast */

export function createToastStore() {
  /** @type {Toast[]} */
  let toasts = [];
  let nextId = 1;
  const listeners = new Set();
  /** @type {Map<number, { timer: any, startedAt: number, remaining: number }>} */
  const timers = new Map();

  const emit = () => {
    toasts = [...toasts];
    listeners.forEach((l) => l());
  };

  function clearTimer(id) {
    const entry = timers.get(id);
    if (entry) clearTimeout(entry.timer);
    timers.delete(id);
  }

  function remove(id) {
    clearTimer(id);
    toasts = toasts.filter((t) => t.id !== id);
    emit();
  }

  function arm(id, ms) {
    clearTimer(id);
    const timer = setTimeout(() => dismiss(id), ms);
    timers.set(id, { timer, startedAt: Date.now(), remaining: ms });
  }

  function dismiss(id) {
    const toast = toasts.find((t) => t.id === id);
    if (!toast || toast.leaving) return;
    clearTimer(id);
    toast.leaving = true;
    emit();
    setTimeout(() => remove(id), TOAST_LEAVE_MS);
  }

  /** @param {ToastInput} input */
  function push(input) {
    if (input.key) {
      const existing = toasts.find((t) => t.key === input.key && !t.leaving);
      if (existing) remove(existing.id);
    }
    const id = nextId++;
    toasts.push({ kind: 'info', ...input, id, leaving: false });
    const live = toasts.filter((t) => !t.leaving);
    for (let i = 0; i < live.length - TOAST_MAX; i += 1) dismiss(live[i].id);
    emit();
    const duration = input.duration === undefined ? TOAST_VISIBLE_MS : input.duration;
    if (duration !== null) arm(id, duration);
    return id;
  }

  function pause(id) {
    const entry = timers.get(id);
    if (!entry) return;
    clearTimeout(entry.timer);
    entry.remaining = Math.max(0, entry.remaining - (Date.now() - entry.startedAt));
    entry.timer = null;
  }

  function resume(id) {
    const entry = timers.get(id);
    if (!entry || entry.timer !== null) return;
    arm(id, entry.remaining);
  }

  return {
    push,
    dismiss,
    pause,
    resume,
    getSnapshot: () => toasts,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}

/** The app-wide store. */
export const toastStore = createToastStore();

/**
 * Shows a toast from anywhere (no hooks, no context): `toast({ kind: 'success', title: 'Guardado' })`.
 * @param {ToastInput} input
 * @returns {number} id
 */
export function toast(input) {
  return toastStore.push(input);
}
