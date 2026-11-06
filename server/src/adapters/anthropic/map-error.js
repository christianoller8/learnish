// SDK error -> AI error code (table of ARCHITECTURE §6.11). Duck-typed on `status` and `name` so the
// mapping works for the real SDK classes and for the fakes used in tests.

/** Spanish messages shown in the UI, per code. */
export const AI_MESSAGES_ES = {
  AI_KEY_INVALID: 'La clave de API no es válida o no tiene permisos.',
  AI_BILLING: 'Tu cuenta de Anthropic no tiene saldo disponible.',
  AI_RATE_LIMITED: 'Demasiadas peticiones; prueba en unos minutos.',
  AI_UNAVAILABLE: 'Claude está saturado ahora mismo; inténtalo más tarde.',
  AI_OFFLINE: 'No hay conexión con Anthropic. Revisa tu Internet.',
  AI_REFUSED: 'Claude no ha podido corregir este texto.',
  AI_BAD_RESPONSE: 'La respuesta llegó incompleta; vuelve a intentarlo.',
};

const MODEL_UNAVAILABLE_ES = 'El modelo no está disponible para tu cuenta.';

/** `retry-after` header (seconds) from an SDK error, when present and numeric. */
function retryAfterSeconds(error) {
  const headers = error?.headers;
  const raw = typeof headers?.get === 'function' ? headers.get('retry-after') : headers?.['retry-after'];
  const seconds = Number(raw);
  return raw !== undefined && raw !== null && Number.isFinite(seconds) && seconds >= 0 ? seconds : undefined;
}

/**
 * @param {any} error
 * @returns {{ code: import('../../types.js').AiErrorCode, message: string, retryAfterSeconds?: number }}
 */
export function classifySdkError(error) {
  const status = typeof error?.status === 'number' ? error.status : undefined;
  if (error?.name === 'AiError' && error.code) return { code: error.code, message: AI_MESSAGES_ES[error.code] ?? error.message };
  if (status === 401 || status === 403) return { code: 'AI_KEY_INVALID', message: AI_MESSAGES_ES.AI_KEY_INVALID };
  if (status === 402) return { code: 'AI_BILLING', message: AI_MESSAGES_ES.AI_BILLING };
  // Anthropic reports an empty balance as a 400 invalid_request_error that mentions the credit balance.
  if (status === 400 && /credit balance/i.test(String(error?.message))) return { code: 'AI_BILLING', message: AI_MESSAGES_ES.AI_BILLING };
  if (status === 404) return { code: 'AI_UNAVAILABLE', message: MODEL_UNAVAILABLE_ES };
  if (status === 429) {
    const retry = retryAfterSeconds(error);
    return { code: 'AI_RATE_LIMITED', message: AI_MESSAGES_ES.AI_RATE_LIMITED, ...(retry !== undefined ? { retryAfterSeconds: retry } : {}) };
  }
  if (status !== undefined && status >= 500) return { code: 'AI_UNAVAILABLE', message: AI_MESSAGES_ES.AI_UNAVAILABLE };
  if (status === undefined && /Connection|Timeout|fetch failed|ECONN|ENOTFOUND|EAI_AGAIN/i.test(`${error?.name} ${error?.message} ${error?.cause?.code ?? ''}`)) {
    return { code: 'AI_OFFLINE', message: AI_MESSAGES_ES.AI_OFFLINE };
  }
  // Anything else (400 for other reasons, unexpected failures): treat as a bad answer from the service.
  return { code: 'AI_BAD_RESPONSE', message: AI_MESSAGES_ES.AI_BAD_RESPONSE };
}
