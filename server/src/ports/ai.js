/**
 * Port AiFeedbackClient (adapters.ai).
 * Claude client (async). Errors: throws AiError(code, {retryAfterSeconds?}).
 *
 * Contract (ARCHITECTURE §3.2). Changing a signature after phase 0 needs the orchestrator's approval.
 * Types come from ../types.js.
 *
 * @typedef {object} AiFeedbackClient
 * @property {Function} reviewWriting `reviewWriting(input: WritingReviewInput, apiKey: string): Promise<{feedback: WritingFeedback, model: string, usage: {inputTokens: number, outputTokens: number}}>`
 * @property {Function} explainMistake `explainMistake(input: ExplainInput, apiKey: string): Promise<{explanation: ExplanationPayload, model: string, usage: AiUsage}>`
 * @property {Function} generateTask `generateTask(input: GenerateInput, apiKey: string): Promise<{draft: object, model: string, usage: AiUsage}>`
 * @property {Function} reviewSpeaking `reviewSpeaking(input: SpeakingReviewInput, apiKey: string): Promise<{feedback: SpeakingFeedback, model: string, usage: AiUsage}>`
 * @property {Function} testKey `testKey(apiKey: string): Promise<{ok: true, unavailableModels: string[]} | {ok: false, code: AiErrorCode, message: string}>` - checks every distinct model of AI_MODELS with models.retrieve; fails only when the Writing model fails
 */

/** Method names every implementation of AiFeedbackClient must provide. */
export const aiFeedbackClientMethods = ["reviewWriting","explainMistake","generateTask","reviewSpeaking","testKey"];
