/**
 * Reading evidence (R8): finds the quote that justifies an answer inside the text of a Part 5 or Part 7 task.
 * Pure and forgiving: if the quote is not there it simply returns nothing, never throws.
 */

/** One character folded for matching: typographic quotes become plain ones and capitals become lower case. */
function fold(char) {
  if (char === '‘' || char === '’') return "'";
  if (char === '“' || char === '”') return '"';
  return char.toLowerCase();
}

/**
 * Collapses whitespace runs into one space and folds the characters, remembering where each kept character
 * came from. `origin[i]` is `{ p, o }` (paragraph, offset) or `null` for the space added between paragraphs.
 * @param {string[]} paragraphs
 */
function flatten(paragraphs) {
  let text = '';
  const origin = [];
  paragraphs.forEach((paragraph, p) => {
    if (p > 0 && text && !text.endsWith(' ')) {
      text += ' ';
      origin.push(null);
    }
    let o = 0;
    for (const char of String(paragraph ?? '')) {
      if (/\s/.test(char)) {
        if (text && !text.endsWith(' ')) {
          text += ' ';
          origin.push({ p, o });
        }
      } else {
        const folded = fold(char);
        for (let k = 0; k < folded.length; k += 1) {
          text += folded[k];
          origin.push({ p, o });
        }
      }
      o += char.length;
    }
  });
  return { text: text.trimEnd(), origin };
}

/**
 * Ranges of `evidence` inside `paragraphs`, one per paragraph it touches (a quote may cross paragraphs).
 * Whitespace is normalized and case/typographic quotes are ignored. `end` is exclusive.
 *
 * @param {string[]} paragraphs
 * @param {string|undefined|null} evidence
 * @returns {{ paragraph: number, start: number, end: number }[]}
 */
export function findEvidenceRanges(paragraphs, evidence) {
  if (typeof evidence !== 'string' || !Array.isArray(paragraphs) || paragraphs.length === 0) return [];
  const needle = flatten([evidence]).text;
  if (!needle) return [];
  const { text, origin } = flatten(paragraphs);
  const at = text.indexOf(needle);
  if (at < 0) return [];

  const ranges = [];
  for (let i = at; i < at + needle.length; i += 1) {
    const from = origin[i];
    if (!from) continue;
    const last = ranges[ranges.length - 1];
    if (last && last.paragraph === from.p) last.end = from.o + 1;
    else ranges.push({ paragraph: from.p, start: from.o, end: from.o + 1 });
  }
  return ranges;
}

/**
 * Cuts a paragraph at the boundaries of the given marks so each piece knows which marks cover it.
 * @param {string} text
 * @param {{ id: string, start: number, end: number }[]} marks
 * @returns {{ text: string, ids: string[] }[]}
 */
export function segmentParagraph(text, marks) {
  const cuts = new Set([0, text.length]);
  for (const mark of marks) {
    cuts.add(Math.max(0, Math.min(text.length, mark.start)));
    cuts.add(Math.max(0, Math.min(text.length, mark.end)));
  }
  const points = [...cuts].sort((a, b) => a - b);
  const pieces = [];
  for (let i = 0; i < points.length - 1; i += 1) {
    const [start, end] = [points[i], points[i + 1]];
    if (start === end) continue;
    pieces.push({ text: text.slice(start, end), ids: marks.filter((m) => m.start <= start && m.end >= end).map((m) => m.id) });
  }
  return pieces.length ? pieces : [{ text, ids: [] }];
}
