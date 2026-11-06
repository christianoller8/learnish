const WORD = /[\p{L}\p{N}]+(?:['’-][\p{L}\p{N}]+)*/gu;

/**
 * Counts words like the exam does: contractions and hyphenated compounds are one word,
 * punctuation alone is nothing.
 * @param {string|null|undefined} text
 */
export function countWords(text) {
  if (!text) return 0;
  return (text.match(WORD) ?? []).length;
}
