/**
 * Port GeneratedRepository (adapters.generated).
 * AI-generated exercises, kept apart from the disposable projection of content/ (MEJORAS §2.3, R18).
 *
 * @typedef {object} GeneratedRepository
 * @property {Function} nextSequence `nextSequence(): number` - atomic, monotonic counter (app_kv 'generated_seq'); numbers are never reused
 * @property {Function} insert `insert(task: NewGeneratedTask, questions: QuestionRecord[]): void` - task and questions in one transaction
 * @property {Function} getTask `getTask(id: string): GeneratedTaskRecord | null`
 * @property {Function} list `list(filter?: {type?: TaskType, status?: 'active'|'flagged'}): GeneratedTaskRecord[]` - newest first
 * @property {Function} getQuestion `getQuestion(id: string): QuestionRecord | null`
 * @property {Function} listQuestions `listQuestions(taskId: string): QuestionRecord[]` - order: n
 * @property {Function} setStatus `setStatus(id: string, status: 'active'|'flagged', note: string | null, at: number): GeneratedTaskRecord | null`
 * @property {Function} remove `remove(id: string): boolean` - deletes the task and its questions
 */

/** Method names every implementation of GeneratedRepository must provide. */
export const generatedRepositoryMethods = ["nextSequence","insert","getTask","list","getQuestion","listQuestions","setStatus","remove"];
