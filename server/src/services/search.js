// SearchService: groups the hits with the route each one opens (ARCHITECTURE §7.3).
import { buildSlots } from '../domain/album.js';
import { componentOfType } from '../domain/components.js';
import { correctQuery } from '../domain/fuzzy.js';
import { invalid } from './common.js';

const GROUPS = [
  { kind: 'theory', labelEs: 'Teoría' },
  { kind: 'task', labelEs: 'Práctica' },
  { kind: 'vocab', labelEs: 'Vocabulario' },
];

export function createSearchService({ adapters }) {
  const { content } = adapters;

  function routeOf(hit, task) {
    if (hit.kind === 'theory') return `/theory/${hit.refId}`;
    if (hit.kind === 'vocab') return `/flashcards/${content.getVocabCard(hit.refId)?.deck ?? ''}?card=${hit.refId}`;
    if (task.type.startsWith('writing.')) return `/writing/task/${task.id}`;
    if (task.type.startsWith('speaking.')) return `/speaking/task/${task.id}`;
    return `/practice/task/${task.id}`;
  }

  // The vocabulary of the index only changes when the content is reloaded, which changes its hash.
  let vocabulary = { hash: null, terms: [] };
  function indexVocabulary() {
    const hash = content.getMeta()?.hash ?? null;
    if (vocabulary.hash !== hash || hash === null) vocabulary = { hash, terms: content.listSearchTerms() };
    return vocabulary.terms;
  }

  function search(q, limit = 20) {
    const query = String(q ?? '').trim();
    if (query.length < 2 || query.length > 100) throw invalid('La búsqueda debe tener entre 2 y 100 caracteres.');
    let hits = content.search(query, { limit });
    // Typo tolerance (R20): only when the exact search finds nothing.
    let correctedQuery = null;
    if (hits.length === 0) {
      const fix = correctQuery(query, indexVocabulary());
      if (fix.changed) {
        hits = content.search(fix.query, { limit });
        if (hits.length > 0) correctedQuery = fix.query;
      }
    }
    const numbers = new Map(buildSlots(content.listTasks(), content.listExams()).map((s) => [s.taskId, s.number]));
    const groups = GROUPS.map(({ kind, labelEs }) => ({
      kind,
      labelEs,
      items: hits.filter((hit) => hit.kind === kind).map((hit) => {
        const task = kind === 'task' ? content.getTask(hit.refId) : null;
        const page = kind === 'theory' ? content.getTheory(hit.refId) : null;
        let meta = {};
        if (task) meta = { stickerNumber: numbers.get(task.id) ?? null, component: componentOfType(task.type), questionCount: task.questionIds.length };
        if (page) meta = { kind: page.kind, hasMiniTest: Boolean(page.payload.miniTestTaskId) };
        return { id: hit.refId, title: hit.title, snippet: hit.snippet, route: routeOf(hit, task), meta };
      }),
    })).filter((group) => group.items.length > 0);
    // `correctedQuery` is the spelling the typo-tolerant search fell back to; null when the exact search worked or nothing helped.
    return { query, total: groups.reduce((total, g) => total + g.items.length, 0), groups, correctedQuery };
  }

  return { search };
}
