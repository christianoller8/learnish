/**
 * Open state of the guided tour plus the session flags that decide when it starts by itself (MEJORAS R20).
 * The store is tiny and external (useSyncExternalStore-friendly) so Settings, Welcome and the shell can all
 * talk to it without a provider.
 */

export function createTourStore() {
  let open = false;
  const listeners = new Set();
  const emit = () => listeners.forEach((listener) => listener());
  return {
    start() {
      if (open) return;
      open = true;
      emit();
    },
    stop() {
      if (!open) return;
      open = false;
      emit();
    },
    isOpen: () => open,
    /** @param {() => void} listener */
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}

/** The app-wide tour store. `tourStore.start()` launches the tour (Settings: "Repetir la visita guiada"). */
export const tourStore = createTourStore();

const PENDING_KEY = 'learnish.tour.pending';
const NOVELTY_KEY = 'learnish.tour.noveltyShown';

const getFlag = (key) => {
  try {
    return sessionStorage.getItem(key) === '1';
  } catch {
    return false;
  }
};
const setFlag = (key, value) => {
  try {
    if (value) sessionStorage.setItem(key, '1');
    else sessionStorage.removeItem(key);
  } catch {
    /* session storage blocked: the tour just does not start by itself */
  }
};

/** `/welcome` calls this when the user presses "Empezar": the shell starts the tour once it has loaded Home. */
export const markTourPending = () => setFlag(PENDING_KEY, true);

/** True once after `markTourPending()`, then false. */
export function consumeTourPending() {
  const pending = getFlag(PENDING_KEY);
  if (pending) setFlag(PENDING_KEY, false);
  return pending;
}

/** The "Novedades de Learnish 2.1" toast appears once per session. */
export const markNoveltyShown = () => setFlag(NOVELTY_KEY, true);
export const noveltyShownThisSession = () => getFlag(NOVELTY_KEY);

/**
 * Automated browsers (Playwright, WebDriver) never get the novelty toast: it would sit over the controls a test
 * is about to click. Real users are never automated.
 * @param {{ webdriver?: boolean }|undefined} [nav]
 */
export function isAutomatedBrowser(nav = typeof navigator === 'undefined' ? undefined : navigator) {
  return Boolean(nav?.webdriver);
}
