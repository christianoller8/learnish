/**
 * Port AiUsageRepository (adapters.aiUsage).
 * Common log of AI calls (explain, generate, speaking) and the cached explanations (MEJORAS §2.3).
 *
 * @typedef {object} AiUsageRepository
 * @property {Function} insertCall `insertCall(c: {feature: AiFeature, refType?: string, refId?: string, dayKey: DayKey, model: string, requestedAt: number}): number` - starts as 'pending'
 * @property {Function} finishCall `finishCall(id: number, p: {status: 'ok'|'error', errorCode?: string, model?: string, refId?: string, inputTokens?: number, outputTokens?: number, cacheReadTokens?: number, cacheWriteTokens?: number, finishedAt: number}): void`
 * @property {Function} countBilledForDay `countBilledForDay(feature: AiFeature, day: DayKey): number` - pending or ok rows, plus errors AI_REFUSED, AI_BAD_RESPONSE and AI_TIMEOUT
 * @property {Function} hasPending `hasPending(feature: AiFeature, sinceAt: number): boolean` - a pending call requested at or after `sinceAt`
 * @property {Function} expirePending `expirePending(q: {olderThan: number, finishedAt: number}): number` - pending calls requested before `olderThan` become error: AI_TIMEOUT (still billed: the request may have been charged) for generate, generate_repair and speaking, AI_UNAVAILABLE (not billed) for the rest
 * @property {Function} usageForDay `usageForDay(day: DayKey): {feature: AiFeature, calls: number, billedCalls: number, inputTokens: number, outputTokens: number, cacheReadTokens: number, cacheWriteTokens: number}[]` - one row per feature with calls, ordered by feature
 * @property {Function} getExplanation `getExplanation(questionId: string, responseKey: string): {keyHash: string, model: string, payload: ExplanationPayload, createdAt: number} | null`
 * @property {Function} saveExplanation `saveExplanation(e: {questionId: string, responseKey: string, keyHash: string, model: string, payload: ExplanationPayload, createdAt: number}): void` - upsert
 */

/** Method names every implementation of AiUsageRepository must provide. */
export const aiUsageRepositoryMethods = ["insertCall","finishCall","countBilledForDay","hasPending","expirePending","usageForDay","getExplanation","saveExplanation"];
