// Tolerant comparison for typed answers (open cloze, word formation, key word transformations).

// Normalizes case, curly quotes, contractions, punctuation and whitespace so that
// "Don't  touch." and "do not touch" compare equal.
export function normalize(input) {
  let s = String(input || '').toLowerCase().replace(/[‘’ʼ`]/g, "'");
  s = s
    .replace(/\bcan't\b/g, 'can not')
    .replace(/\bcannot\b/g, 'can not')
    .replace(/\bwon't\b/g, 'will not')
    .replace(/\bshan't\b/g, 'shall not')
    .replace(/n't\b/g, ' not')
    .replace(/\bi'm\b/g, 'i am')
    .replace(/'re\b/g, ' are')
    .replace(/'ve\b/g, ' have')
    .replace(/'ll\b/g, ' will');
  return s
    .replace(/'/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

// True when `value` matches any accepted answer of `item` (item.answers[]).
export function isTypedCorrect(item, value) {
  const v = normalize(value);
  if (!v) return false;
  return item.answers.some(a => normalize(a) === v);
}

// Count how many items were answered (non-empty) and how many of those are correct.
export function scoreTyped(items, answers) {
  let attempted = 0;
  let correct = 0;
  items.forEach(it => {
    const val = (answers || {})[it.id];
    if (normalize(val)) {
      attempted++;
      if (isTypedCorrect(it, val)) correct++;
    }
  });
  return { attempted, correct };
}

// Small deterministic hash used to remember which writing texts were already counted.
export function hashText(text) {
  const t = normalize(text);
  let h = 5381;
  for (let i = 0; i < t.length; i++) h = ((h << 5) + h + t.charCodeAt(i)) | 0;
  return t.length + ':' + (h >>> 0).toString(36);
}
