/**
 * Tiny external store for the in-app reminder banner (useSyncExternalStore-friendly). The study-reminder hook
 * shows it; Settings ("Probar") can show it too; `ReminderBanner` renders it.
 * @typedef {{ remaining: number }} ReminderBanner
 */

export function createReminderStore() {
  /** @type {ReminderBanner|null} */
  let banner = null;
  const listeners = new Set();
  const emit = () => listeners.forEach((listener) => listener());
  return {
    /** @param {number} remaining XP missing for today's goal */
    show(remaining) {
      banner = { remaining };
      emit();
    },
    dismiss() {
      if (banner === null) return;
      banner = null;
      emit();
    },
    getSnapshot: () => banner,
    /** @param {() => void} listener */
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}

/** The app-wide store. */
export const reminderStore = createReminderStore();
