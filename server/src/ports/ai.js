/**
 * Port AiFeedbackClient (adapters.ai).
 * Claude client (async). Errors: throws AiError(code, {retryAfterSeconds?}).
 *
 * Contract (ARCHITECTURE §3.2). Changing a signature after phase 0 needs the orchestrator's approval.
 * Types come from ../types.js.
 *
 * @typedef {object} AiFeedbackClient
 * @property {Function} reviewWriting `reviewWriting(input: WritingReviewInput, apiKey: string): Promise<{feedback: WritingFeedback, model: string, usage: {inputTokens: number, outputTokens: number}}>`
 * @property {Function} testKey `testKey(apiKey: string): Promise<{ok: true} | {ok: false, code: AiErrorCode, message: string}>`
 */

/** Method names every implementation of AiFeedbackClient must provide. */
export const aiFeedbackClientMethods = ["reviewWriting","testKey"];
