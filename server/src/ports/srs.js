/**
 * Port SrsRepository (adapters.srs).
 * Spaced repetition cards (Leitner boxes).
 *
 * Contract (ARCHITECTURE §3.2). Changing a signature after phase 0 needs the orchestrator's approval.
 * Types come from ../types.js.
 *
 * @typedef {object} SrsRepository
 * @property {Function} get `get(kind: SrsKind, refId: string): SrsCard | null`
 * @property {Function} getById `getById(id: number): SrsCard | null`
 * @property {Function} upsert `upsert(card: SrsCardInput): SrsCard` - by (kind, refId)
 * @property {Function} listDue `listDue(kind: SrsKind, today: DayKey, limit: number): SrsCard[]` - retired = 0 and dueDay <= today; order dueDay, box
 * @property {Function} summary `summary(kind: SrsKind, today: DayKey): {total: number, due: number, retired: number}`
 * @property {Function} countCreatedOn `countCreatedOn(kind: SrsKind, day: DayKey): number` - new cards shown that day
 * @property {Function} insertReview `insertReview(r: NewSrsReview): number`
 * @property {Function} countReviews `countReviews(q: {kind: SrsKind, day?: DayKey}): number`
 * @property {Function} listRefIds `listRefIds(kind: SrsKind): string[]`
 */

/** Method names every implementation of SrsRepository must provide. */
export const srsRepositoryMethods = ["get","getById","upsert","listDue","summary","countCreatedOn","insertReview","countReviews","listRefIds"];
