/**
 * Error raised by the API client for every failure. Mirrors the server body of ARCHITECTURE §7.2:
 * `{ error: { code, message, details } }`. Client-side codes (status 0): NETWORK, TIMEOUT, ABORTED.
 */
export class ApiError extends Error {
  /**
   * @param {number} status  HTTP status, 0 for network failures
   * @param {string} code  server code (VALIDATION_ERROR, ALREADY_ANSWERED...) or NETWORK / TIMEOUT / ABORTED / HTTP_ERROR
   * @param {string} message  Spanish text ready for the UI
   * @param {unknown} [details]
   */
  constructor(status, code, message, details) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

/** True when the server could not be reached (server-down screen territory). */
export function isNetworkError(error) {
  return error instanceof ApiError && error.code === 'NETWORK';
}

/** True for AI error codes that Settings explains (key missing, billing, consent...). */
export function isAiError(error) {
  return error instanceof ApiError && typeof error.code === 'string' && error.code.startsWith('AI_');
}

/**
 * User-facing message for any thrown value.
 * @param {unknown} error
 * @param {string} [fallback]
 */
export function errorMessage(error, fallback = 'No se ha podido completar la acción. Inténtalo de nuevo.') {
  if (error instanceof ApiError && error.message) return error.message;
  return fallback;
}
