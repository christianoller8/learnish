/**
 * What a task body (renderer) receives from the player or from the exam runner. Bodies are presentational:
 * they never call the API.
 *
 * @typedef {object} BodyContext
 * @property {any} task  public task (`GET /api/tasks/:id` → `task`)
 * @property {import('../answerState.js').PlayerQuestion[]} questions
 * @property {Record<string, any>} answers  drafts: `{ choice }` or `{ text }` by question id
 * @property {Record<string, any>} results  grade DTOs by question id (empty in exams)
 * @property {Record<string, number>} xp  XP earned by question id (for the feedback chip)
 * @property {number} current  index of the current question
 * @property {(index: number) => void} setCurrent
 * @property {(questionId: string, response: any) => void} setAnswer  stores a draft; choice answers are graded at once by the practice container
 * @property {() => void} [requestCheck]  asks for "Comprobar" (written answers)
 * @property {boolean} readOnly  fields disabled (saving, graded or locked)
 * @property {boolean} [canExplain]  offer "Explícame este error" after a wrong answer (practice and review, never in exams)
 * @property {boolean} showFeedback  show explanations (practice) or not (exam)
 * @property {string} [component]  component id of the task, for chips
 * @property {number|null} [acceptingId]  attempt being accepted right now
 * @property {(result: any) => void} [onAccept]
 * @property {(result: any) => void} [onFlag]
 * @property {import('react').ReactNode} [footer]  extra node at the end of the side panel
 * @property {'practice'|'exam'|'review'} mode
 * @property {Set<string>} [flagged]  questions marked in the exam
 */
export {};
