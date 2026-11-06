import { isReducedMotion } from '../../lib/theme/preferences.js';

/**
 * True when animations must be reduced. Reads the `html.rm` switch that ThemeProvider maintains, so
 * feature screens work (and are testable) without the provider.
 */
export function useReduced() {
  return isReducedMotion();
}
