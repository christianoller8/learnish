/**
 * Minimal rich text of the content (ARCHITECTURE §5.13): only `**bold**` and `*italic*`. The renderer builds
 * React nodes from these tokens, so no HTML is ever interpreted.
 * @param {unknown} text
 * @returns {{ type: 'text'|'strong'|'em', value: string }[]}
 */
export function parseRich(text) {
  if (typeof text !== 'string' || text === '') return [];
  const tokens = [];
  const pattern = /\*\*(.+?)\*\*|\*(.+?)\*/g;
  let last = 0;
  for (let match = pattern.exec(text); match; match = pattern.exec(text)) {
    if (match.index > last) tokens.push({ type: 'text', value: text.slice(last, match.index) });
    tokens.push(match[1] !== undefined ? { type: 'strong', value: match[1] } : { type: 'em', value: match[2] });
    last = match.index + match[0].length;
  }
  if (last < text.length) tokens.push({ type: 'text', value: text.slice(last) });
  return tokens;
}

const PAPER_LABEL = { listening: 'Listening', writing: 'Writing', speaking: 'Speaking' };

/** Short label for an `examRelevance` task type: "Part 4", "Listening, Part 2", "Mini-test". */
export function examRelevanceLabel(type) {
  if (type === 'drill') return 'Mini-test';
  const match = /^(\w+)\.p(\d+)$/.exec(type ?? '');
  if (!match) return String(type ?? '');
  const [, paper, part] = match;
  return paper === 'rue' ? `Part ${part}` : `${PAPER_LABEL[paper] ?? paper}, Part ${part}`;
}

const fold = (text) =>
  String(text ?? '')
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase();

/** Splits the theory list into exam guides and grammar sheets, keeping the server order. */
export function groupTopics(topics) {
  return {
    guides: topics.filter((t) => t.kind === 'guide'),
    grammar: topics.filter((t) => t.kind !== 'guide'),
  };
}

/** Case and accent-insensitive filter over title, Spanish title, summary and tags. */
export function filterTopics(topics, query) {
  const q = fold(query).trim();
  if (!q) return topics;
  return topics.filter((t) => fold([t.title, t.titleEs, t.summaryEs, ...(t.tags ?? [])].join(' ')).includes(q));
}

/** The text of a rich string without its `**` and `*` marks (what the synthesizer should read). */
export function plainRich(text) {
  return parseRich(text)
    .map((token) => token.value)
    .join('');
}
