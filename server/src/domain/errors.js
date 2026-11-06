// Errors shared by services, HTTP and adapters.

/** Business error; `http/` translates `code` with the table of ARCHITECTURE §7.2. Messages are in Spanish. */
export class DomainError extends Error {
  /**
   * @param {string} code  e.g. 'NOT_FOUND', 'CONFLICT', 'STALE_DRAFT'
   * @param {string} message  text for the UI, in Spanish
   * @param {object} [details]
   */
  constructor(code, message, details = undefined) {
    super(message);
    this.name = 'DomainError';
    this.code = code;
    this.details = details;
  }
}

/** Error of the AI client; `code` is one of AI_KEY_INVALID, AI_BILLING, AI_RATE_LIMITED, AI_UNAVAILABLE, AI_OFFLINE, AI_REFUSED, AI_BAD_RESPONSE. */
export class AiError extends Error {
  /**
   * @param {string} code
   * @param {{ retryAfterSeconds?: number, message?: string }} [options]
   */
  constructor(code, { retryAfterSeconds, message } = {}) {
    super(message ?? code);
    this.name = 'AiError';
    this.code = code;
    this.retryAfterSeconds = retryAfterSeconds;
  }
}
