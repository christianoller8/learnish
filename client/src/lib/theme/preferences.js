/**
 * Theme and motion preference logic (pure helpers; ThemeProvider wires them to React).
 * Preferences live in the server profile; localStorage only mirrors them so the first paint
 * (public/theme-init.js) already matches. Every storage access is wrapped in try/catch.
 */

export const THEME_KEY = 'learnish.theme';
export const MOTION_KEY = 'learnish.motion';

/** @typedef {'system'|'light'|'dark'} ThemePreference */
/** @typedef {'system'|'reduce'|'full'} MotionPreference */

export const THEME_VALUES = /** @type {const} */ (['system', 'light', 'dark']);
export const MOTION_VALUES = /** @type {const} */ (['system', 'reduce', 'full']);

/**
 * Whether motion must be reduced.
 * @param {MotionPreference|string|undefined} preference
 * @param {boolean} systemReduces  value of `prefers-reduced-motion: reduce`
 */
export function shouldReduceMotion(preference, systemReduces) {
  if (preference === 'reduce') return true;
  if (preference === 'full') return false;
  return Boolean(systemReduces);
}

/**
 * Writes the theme on the root element: `data-theme="light|dark"`, or nothing for "system".
 * @param {ThemePreference|string} theme
 * @param {HTMLElement} [root]
 */
export function applyTheme(theme, root = document.documentElement) {
  if (theme === 'light' || theme === 'dark') root.setAttribute('data-theme', theme);
  else root.removeAttribute('data-theme');
}

/**
 * Toggles `html.rm` and returns whether motion is reduced.
 * @param {MotionPreference|string} preference
 * @param {boolean} systemReduces
 * @param {HTMLElement} [root]
 */
export function applyMotion(preference, systemReduces, root = document.documentElement) {
  const reduce = shouldReduceMotion(preference, systemReduces);
  root.classList.toggle('rm', reduce);
  return reduce;
}

/** Current reduced-motion state, for non-React code (celebration bus, counters). */
export function isReducedMotion() {
  return typeof document !== 'undefined' && document.documentElement.classList.contains('rm');
}

/**
 * Reduced-motion answer for components rendered outside `ThemeProvider` (isolated tests, error screens):
 * the `html.rm` class, else a stored "full" preference means no, else the system setting.
 */
export function reducedMotionFallback() {
  if (isReducedMotion()) return true;
  if (readStoredPreference(MOTION_KEY, MOTION_VALUES) === 'full') return false;
  return typeof window !== 'undefined' && Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches);
}

/**
 * @param {string} key
 * @param {readonly string[]} allowed
 * @param {string} [fallback]
 */
export function readStoredPreference(key, allowed, fallback = 'system') {
  try {
    const value = localStorage.getItem(key);
    return value && allowed.includes(value) ? value : fallback;
  } catch {
    return fallback;
  }
}

/**
 * @param {string} key
 * @param {string} value
 */
export function writeStoredPreference(key, value) {
  try {
    localStorage.setItem(key, value);
  } catch {
    /* storage blocked: the profile on the server remains the source of truth */
  }
}

export const READING_SIZE_KEY = 'learnish.readingSize';
export const CONTRAST_KEY = 'learnish.contrast';

/** @typedef {'s'|'m'|'l'|'xl'} ReadingSize */
/** @typedef {'system'|'more'} ContrastPreference */

export const READING_SIZE_VALUES = /** @type {const} */ (['s', 'm', 'l', 'xl']);
export const CONTRAST_VALUES = /** @type {const} */ (['system', 'more']);

/**
 * Size of the long English texts: `data-reading-size` on the root (`--reading-scale` in tokens.css).
 * The default size "m" sets no attribute.
 * @param {ReadingSize|string} size
 * @param {HTMLElement} [root]
 */
export function applyReadingSize(size, root = document.documentElement) {
  if (size === 's' || size === 'l' || size === 'xl') root.setAttribute('data-reading-size', size);
  else root.removeAttribute('data-reading-size');
}

/**
 * Forces high contrast with `data-contrast="more"`; "system" leaves it to `prefers-contrast: more`.
 * @param {ContrastPreference|string} contrast
 * @param {HTMLElement} [root]
 */
export function applyContrast(contrast, root = document.documentElement) {
  if (contrast === 'more') root.setAttribute('data-contrast', 'more');
  else root.removeAttribute('data-contrast');
}

export const RAIL_KEY = 'learnish.rail';

/** Whether the user folded the rail to icons (a window preference: it lives only in localStorage). */
export function readRailCollapsed() {
  return readStoredPreference(RAIL_KEY, ['collapsed', 'expanded'], 'expanded') === 'collapsed';
}

/** @param {boolean} collapsed */
export function writeRailCollapsed(collapsed) {
  writeStoredPreference(RAIL_KEY, collapsed ? 'collapsed' : 'expanded');
}

/**
 * Mirrors the rail state on `<html data-rail="collapsed">` (nothing when expanded) so the shell CSS can
 * match the first paint; `public/theme-init.js` sets it before React mounts.
 * @param {boolean} collapsed
 * @param {HTMLElement} [root]
 */
export function applyRail(collapsed, root = document.documentElement) {
  if (collapsed) root.setAttribute('data-rail', 'collapsed');
  else root.removeAttribute('data-rail');
}
