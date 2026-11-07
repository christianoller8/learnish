// ContentRepository over SQLite: the throwaway projection of content/ plus the FTS5 index (ARCHITECTURE §4.3).
import { bundleCounts } from '../../../content-schema/index.js';

const MAX_SEARCH_TOKENS = 8;
const SEARCH_KINDS = ['theory', 'task', 'vocab'];
const json = (value) => JSON.stringify(value ?? null);

/**
 * Turns free text into a safe FTS5 query: at most 8 letter/digit tokens, each `"token"*`, joined by spaces.
 * Returns null when there is nothing to search for.
 * @param {string} q
 */
export function sanitizeSearchQuery(q) {
  const tokens = String(q ?? '').match(/[\p{L}\p{N}]+/gu) ?? [];
  if (tokens.length === 0) return null;
  return tokens.slice(0, MAX_SEARCH_TOKENS).map((token) => `"${token}"*`).join(' ');
}

const taskFromRow = (row, questionIds) => ({
  id: row.id,
  type: row.type,
  paper: row.paper,
  part: row.part,
  pool: row.pool,
  title: row.title,
  difficulty: row.difficulty,
  tags: JSON.parse(row.tags_json),
  topicId: row.topic_id,
  publicPayload: JSON.parse(row.public_json),
  privatePayload: JSON.parse(row.private_json),
  questionIds,
  sortOrder: row.sort_order,
});

const questionFromRow = (row) => ({
  id: row.id,
  taskId: row.task_id,
  n: row.n,
  component: row.component,
  format: row.format,
  marks: row.marks,
  key: JSON.parse(row.key_json),
  explanationEs: row.explanation_es,
  tags: JSON.parse(row.tags_json),
  reviewMode: row.review_mode,
  context: row.context_json === null ? null : JSON.parse(row.context_json),
  evidence: row.evidence,
});

const theoryFromRow = (row) => ({ id: row.id, kind: row.kind, title: row.title, payload: JSON.parse(row.payload_json), sortOrder: row.sort_order });
const deckFromRow = (row) => ({ id: row.id, title: row.title, payload: JSON.parse(row.payload_json), sortOrder: row.sort_order });
const cardFromRow = (row) => ({ id: row.id, deck: row.deck, payload: JSON.parse(row.payload_json), sortOrder: row.sort_order });
const examFromRow = deckFromRow;

/**
 * @param {import('../driver.js').Db} db
 * @returns {import('../../../ports/content.js').ContentRepository}
 */
export function createContentRepository(db) {
  const questionIdsByTask = (taskIds) => {
    const map = new Map(taskIds.map((id) => [id, []]));
    const rows = db.prepare('SELECT id, task_id FROM content_question ORDER BY task_id, n').all();
    for (const row of rows) map.get(row.task_id)?.push(row.id);
    return map;
  };

  const resolveTitle = (kind, refId, fallback) => {
    if (kind === 'task') return db.prepare('SELECT title FROM content_task WHERE id = @id').get({ id: refId })?.title ?? fallback;
    if (kind === 'theory') return db.prepare('SELECT title FROM content_theory WHERE id = @id').get({ id: refId })?.title ?? fallback;
    const card = db.prepare('SELECT payload_json FROM content_vocab_card WHERE id = @id').get({ id: refId });
    return card ? (JSON.parse(card.payload_json).front ?? fallback) : fallback;
  };

  return {
    replaceAll(bundle, meta) {
      db.transaction(() => {
        for (const table of ['content_search', 'content_vocab_card', 'content_deck', 'content_question', 'content_task', 'content_theory', 'content_exam', 'content_meta']) {
          db.exec(`DELETE FROM ${table}`);
        }
        const insertTask = db.prepare(
          `INSERT INTO content_task (id, type, paper, part, pool, title, difficulty, tags_json, topic_id, public_json, private_json, sort_order)
           VALUES (@id, @type, @paper, @part, @pool, @title, @difficulty, @tags, @topicId, @publicJson, @privateJson, @sortOrder)`,
        );
        for (const t of bundle.tasks) {
          insertTask.run({
            id: t.id, type: t.type, paper: t.paper, part: t.part, pool: t.pool, title: t.title, difficulty: t.difficulty,
            tags: json(t.tags ?? []), topicId: t.topicId ?? null, publicJson: json(t.publicPayload), privateJson: json(t.privatePayload ?? {}), sortOrder: t.sortOrder,
          });
        }
        const insertQuestion = db.prepare(
          `INSERT INTO content_question (id, task_id, n, component, format, marks, key_json, explanation_es, tags_json, review_mode, context_json, evidence)
           VALUES (@id, @taskId, @n, @component, @format, @marks, @keyJson, @explanationEs, @tags, @reviewMode, @contextJson, @evidence)`,
        );
        for (const q of bundle.questions) {
          insertQuestion.run({
            id: q.id, taskId: q.taskId, n: q.n, component: q.component, format: q.format, marks: q.marks, keyJson: json(q.key),
            explanationEs: q.explanationEs, tags: json(q.tags ?? []), reviewMode: q.reviewMode, contextJson: q.context == null ? null : json(q.context),
            evidence: q.evidence ?? null,
          });
        }
        const insertTheory = db.prepare('INSERT INTO content_theory (id, kind, title, payload_json, sort_order) VALUES (@id, @kind, @title, @payload, @sortOrder)');
        for (const t of bundle.theory) insertTheory.run({ id: t.id, kind: t.kind, title: t.title, payload: json(t.payload), sortOrder: t.sortOrder });
        const insertDeck = db.prepare('INSERT INTO content_deck (id, title, payload_json, sort_order) VALUES (@id, @title, @payload, @sortOrder)');
        for (const d of bundle.decks) insertDeck.run({ id: d.id, title: d.title, payload: json(d.payload), sortOrder: d.sortOrder });
        const insertCard = db.prepare('INSERT INTO content_vocab_card (id, deck, payload_json, sort_order) VALUES (@id, @deck, @payload, @sortOrder)');
        for (const c of bundle.cards) insertCard.run({ id: c.id, deck: c.deck, payload: json(c.payload), sortOrder: c.sortOrder });
        const insertExam = db.prepare('INSERT INTO content_exam (id, title, payload_json, sort_order) VALUES (@id, @title, @payload, @sortOrder)');
        for (const e of bundle.exams) insertExam.run({ id: e.id, title: e.title, payload: json(e.payload), sortOrder: e.sortOrder });
        const insertDoc = db.prepare('INSERT INTO content_search (kind, ref_id, title, body, tags) VALUES (@kind, @refId, @title, @body, @tags)');
        for (const d of bundle.searchDocs) insertDoc.run({ kind: d.kind, refId: d.refId, title: d.title, body: d.body, tags: d.tags });
        db.prepare('INSERT INTO content_meta (id, hash, loaded_at, counts_json) VALUES (1, @hash, @loadedAt, @counts)').run({
          hash: meta.hash, loadedAt: meta.loadedAt, counts: json(bundleCounts(bundle)),
        });
      });
    },

    getMeta() {
      const row = db.prepare('SELECT hash, loaded_at, counts_json FROM content_meta WHERE id = 1').get();
      return row ? { hash: row.hash, loadedAt: row.loaded_at, counts: JSON.parse(row.counts_json) } : null;
    },

    getTask(id) {
      const row = db.prepare('SELECT * FROM content_task WHERE id = @id').get({ id });
      if (!row) return null;
      const ids = db.prepare('SELECT id FROM content_question WHERE task_id = @id ORDER BY n').all({ id }).map((r) => r.id);
      return taskFromRow(row, ids);
    },

    listTasks(filter = {}) {
      const where = [];
      const params = {};
      for (const [field, column] of [['type', 'type'], ['paper', 'paper'], ['pool', 'pool'], ['topicId', 'topic_id']]) {
        if (filter[field] !== undefined) {
          where.push(`${column} = @${field}`);
          params[field] = filter[field];
        }
      }
      const rows = db.prepare(`SELECT * FROM content_task ${where.length ? `WHERE ${where.join(' AND ')}` : ''} ORDER BY sort_order, rowid`).all(params);
      const questionIds = questionIdsByTask(rows.map((r) => r.id));
      return rows.map((row) => taskFromRow(row, questionIds.get(row.id)));
    },

    getQuestion(id) {
      const row = db.prepare('SELECT * FROM content_question WHERE id = @id').get({ id });
      return row ? questionFromRow(row) : null;
    },

    listQuestions(taskId) {
      return db.prepare('SELECT * FROM content_question WHERE task_id = @taskId ORDER BY n').all({ taskId }).map(questionFromRow);
    },

    getTheory(id) {
      const row = db.prepare('SELECT * FROM content_theory WHERE id = @id').get({ id });
      return row ? theoryFromRow(row) : null;
    },

    listTheory() {
      return db.prepare('SELECT * FROM content_theory ORDER BY sort_order, rowid').all().map(theoryFromRow);
    },

    listDecks() {
      return db.prepare('SELECT * FROM content_deck ORDER BY sort_order, rowid').all().map(deckFromRow);
    },

    listVocabCards(deck) {
      const rows = deck === undefined
        ? db.prepare('SELECT * FROM content_vocab_card ORDER BY sort_order, rowid').all()
        : db.prepare('SELECT * FROM content_vocab_card WHERE deck = @deck ORDER BY sort_order, rowid').all({ deck });
      return rows.map(cardFromRow);
    },

    getVocabCard(id) {
      const row = db.prepare('SELECT * FROM content_vocab_card WHERE id = @id').get({ id });
      return row ? cardFromRow(row) : null;
    },

    getExam(id) {
      const row = db.prepare('SELECT * FROM content_exam WHERE id = @id').get({ id });
      return row ? examFromRow(row) : null;
    },

    listExams() {
      return db.prepare('SELECT * FROM content_exam ORDER BY sort_order, rowid').all().map(examFromRow);
    },

    listSearchTerms() {
      return db.prepare('SELECT term, doc FROM content_search_terms ORDER BY term').all().map((r) => ({ term: r.term, docs: r.doc }));
    },

    search(q, { limit, kinds } = {}) {
      const match = sanitizeSearchQuery(q);
      if (!match) return [];
      const params = { match, limit: Math.max(1, Math.floor(limit ?? 20)) };
      let kindFilter = '';
      if (kinds && kinds.length > 0) {
        const allowed = kinds.filter((kind) => SEARCH_KINDS.includes(kind));
        if (allowed.length === 0) return [];
        kindFilter = `AND kind IN (${allowed.map((kind, i) => {
          params[`kind${i}`] = kind;
          return `@kind${i}`;
        }).join(', ')})`;
      }
      const rows = db.prepare(
        `SELECT kind, ref_id, title, snippet(content_search, 3, '⟦', '⟧', '…', 12) AS snippet, bm25(content_search, 0, 0, 10, 1, 3) AS rank
         FROM content_search WHERE content_search MATCH @match ${kindFilter} ORDER BY rank LIMIT @limit`,
      ).all(params);
      return rows.map((row) => ({ kind: row.kind, refId: row.ref_id, title: resolveTitle(row.kind, row.ref_id, row.title), snippet: row.snippet, rank: row.rank }));
    },
  };
}
