// Translation of errors into the JSON error envelope (ARCHITECTURE §7.1 and §7.2).

const STATUS = {
  VALIDATION_ERROR: 400,
  FORBIDDEN_HOST: 403,
  CROSS_SITE_BLOCKED: 403,
  NOT_FOUND: 404,
  ALREADY_ANSWERED: 409,
  SESSION_FINISHED: 409,
  CONFLICT: 409,
  STALE_DRAFT: 409,
  MODEL_ANSWER_LOCKED: 409,
  AI_KEY_MISSING: 409,
  AI_CONSENT_REQUIRED: 409,
  AI_IN_PROGRESS: 409,
  NOT_WRONG: 409,
  SPEECH_CONSENT_REQUIRED: 409,
  TRANSCRIPT_MISSING: 409,
  TRANSCRIPT_TOO_SHORT: 409,
  PAYLOAD_TOO_LARGE: 413,
  UNSUPPORTED_MEDIA_TYPE: 415,
  AI_KEY_INVALID: 422,
  AI_BILLING: 422,
  AI_DAILY_LIMIT: 429,
  TOO_MANY_REQUESTS: 429,
  AI_REFUSED: 502,
  AI_BAD_RESPONSE: 502,
  AI_UNAVAILABLE: 503,
  AI_RATE_LIMITED: 503,
  AI_OFFLINE: 503,
  STORAGE_FULL: 507,
  INTERNAL: 500,
};

export function statusForCode(code) {
  return STATUS[code] ?? 500;
}

export function errorBody(code, message, details) {
  return { error: { code, message, details: details ?? {} } };
}

/** Sends an error envelope. */
export function sendError(reply, code, message, details) {
  return reply.code(statusForCode(code)).send(errorBody(code, message, details));
}

/**
 * Fastify error handler: business errors keep their code, validation becomes 400, and anything else is
 * a 500 whose detail only goes to the server log (never a stack trace in the response).
 */
export function errorHandler(error, request, reply) {
  if ((error?.name === 'DomainError' || error?.name === 'AiError') && typeof error.code === 'string' && error.code in STATUS) {
    return sendError(reply, error.code, error.message, error.details ?? (error.retryAfterSeconds ? { retryAfterSeconds: error.retryAfterSeconds } : undefined));
  }
  if (error?.validation) {
    return sendError(reply, 'VALIDATION_ERROR', 'Los datos enviados no son válidos.', { errors: error.validation.map((v) => ({ path: v.instancePath, message: v.message })) });
  }
  switch (error?.code) {
    case 'FST_ERR_CTP_INVALID_MEDIA_TYPE':
      return sendError(reply, 'UNSUPPORTED_MEDIA_TYPE', 'Tipo de contenido no admitido.');
    case 'FST_ERR_CTP_BODY_TOO_LARGE':
      return sendError(reply, 'PAYLOAD_TOO_LARGE', 'El cuerpo de la petición es demasiado grande.');
    case 'FST_ERR_CTP_INVALID_JSON_BODY':
    case 'FST_ERR_CTP_EMPTY_JSON_BODY':
    case 'FST_ERR_CTP_INVALID_CONTENT_LENGTH':
      return sendError(reply, 'VALIDATION_ERROR', 'El cuerpo de la petición no es un JSON válido.');
    default:
  }
  request.log.error({ err: { message: error?.message, code: error?.code, stack: error?.stack } }, 'unexpected error');
  return sendError(reply, 'INTERNAL', 'Ha ocurrido un error inesperado.');
}
