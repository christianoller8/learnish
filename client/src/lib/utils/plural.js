import { formatNumber } from './format.js';

/**
 * Spanish plural word only: `pluralWord(2, 'día', 'días')` -> "días".
 * @param {number} n
 * @param {string} singular
 * @param {string} pluralForm
 */
export function pluralWord(n, singular, pluralForm) {
  return n === 1 ? singular : pluralForm;
}

/**
 * Number plus the right word: `plural(13, 'día', 'días')` -> "13 días", `plural(1, ...)` -> "1 día".
 * @param {number} n
 * @param {string} singular
 * @param {string} pluralForm
 */
export function plural(n, singular, pluralForm) {
  return `${formatNumber(n)} ${pluralWord(n, singular, pluralForm)}`;
}
