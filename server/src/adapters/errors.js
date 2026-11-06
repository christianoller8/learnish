// Default error classes thrown by the adapters (ARCHITECTURE §3 rules and §3.2 `ai`).
// The composition root can inject its own classes (see `createSqliteAdapters` and `createAnthropicClient`)
// so that `instanceof` checks in the HTTP layer keep working; these defaults carry the same fields.

/** Business error with a stable `code` (ARCHITECTURE §7.2). */
export class DomainError extends Error {
  /**
   * @param {string} code
   * @param {string} message  Spanish text that can reach the UI
   * @param {object} [details]
   */
  constructor(code, message, details) {
    super(message);
    this.name = 'DomainError';
    this.code = code;
    this.details = details;
  }
}

/** Error of the Claude client (ARCHITECTURE §3.2 and §6.11). */
export class AiError extends Error {
  /**
   * @param {import('../types.js').AiErrorCode} code
   * @param {{ retryAfterSeconds?: number, message?: string, cause?: unknown }} [options]
   */
  constructor(code, { retryAfterSeconds, message, cause } = {}) {
    super(message ?? code, cause === undefined ? undefined : { cause });
    this.name = 'AiError';
    this.code = code;
    if (retryAfterSeconds !== undefined) this.retryAfterSeconds = retryAfterSeconds;
  }
}
