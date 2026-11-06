/**
 * Port ContentRepository (adapters.content).
 * Projection of content/ (read only except replaceAll).
 *
 * Contract (ARCHITECTURE §3.2). Changing a signature after phase 0 needs the orchestrator's approval.
 * Types come from ../types.js.
 *
 * @typedef {object} ContentRepository
 * @property {Function} replaceAll `replaceAll(bundle: ContentBundle, meta: {hash: string, loadedAt: number}): void` - deletes and inserts everything, FTS included
 * @property {Function} getMeta `getMeta(): {hash: string, loadedAt: number, counts: ContentCounts} | null`
 * @property {Function} getTask `getTask(id: string): TaskRecord | null`
 * @property {Function} listTasks `listTasks(filter?: {type?: TaskType, paper?: Paper, pool?: Pool, topicId?: string}): TaskRecord[]` - order: sortOrder
 * @property {Function} getQuestion `getQuestion(id: string): QuestionRecord | null`
 * @property {Function} listQuestions `listQuestions(taskId: string): QuestionRecord[]` - order: n
 * @property {Function} getTheory `getTheory(id: string): TheoryRecord | null`
 * @property {Function} listTheory `listTheory(): TheoryRecord[]`
 * @property {Function} listDecks `listDecks(): DeckRecord[]`
 * @property {Function} listVocabCards `listVocabCards(deck?: string): VocabCardRecord[]`
 * @property {Function} getVocabCard `getVocabCard(id: string): VocabCardRecord | null`
 * @property {Function} getExam `getExam(id: string): ExamRecord | null`
 * @property {Function} listExams `listExams(): ExamRecord[]`
 * @property {Function} search `search(q: string, opts: {limit: number, kinds?: SearchKind[]}): SearchHit[]` - the adapter sanitises q
 * @property {Function} listSearchTerms `listSearchTerms(): {term: string, docs: number}[]` - every indexed word (lower case, no accents) with the number of documents holding it, ordered by term; feeds the typo-tolerant search (MEJORAS R20)
 */

/** Method names every implementation of ContentRepository must provide. */
export const contentRepositoryMethods = ["replaceAll","getMeta","getTask","listTasks","getQuestion","listQuestions","getTheory","listTheory","listDecks","listVocabCards","getVocabCard","getExam","listExams","search","listSearchTerms"];
