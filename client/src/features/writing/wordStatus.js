import { plural } from '../../lib/utils/plural.js';

/**
 * Word count against the task's official range (DESIGN.md WordCount): below (warning), in range (success),
 * above (error) or empty. The message names how many words are missing or too many.
 * @param {number} count
 * @param {[number, number]} range  e.g. [140, 190]
 * @returns {{ state: 'empty'|'below'|'in'|'above', message: string, count: number }}
 */
export function wordStatus(count, range) {
  const [min, max] = range;
  const words = plural(count, 'palabra', 'palabras');
  if (count === 0) return { state: 'empty', count, message: words };
  if (count < min) {
    const missing = min - count;
    return { state: 'below', count, message: `${words}, ${missing === 1 ? 'falta 1' : `faltan ${missing}`}` };
  }
  if (count > max) {
    const extra = count - max;
    return { state: 'above', count, message: `${words}, ${extra === 1 ? 'sobra 1' : `sobran ${extra}`}` };
  }
  return { state: 'in', count, message: `${words}, dentro del rango` };
}
