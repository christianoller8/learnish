import { aiErrorInfo } from '../writing/aiErrors.js';

/**
 * Message and next step for each failure of "Explícame este error" (R10).
 * @param {string} code  `ApiError.code`
 * @param {{ retryAfterSeconds?: number } | undefined} [details]
 * @param {string} [fallback]  server message, used for codes we do not know
 * @returns {{ message: string, retry: boolean, settings: boolean }}
 */
export function explainErrorInfo(code, details, fallback) {
  switch (code) {
    case 'AI_KEY_MISSING':
      return { message: 'Para pedir explicaciones con IA, añade tu clave en Ajustes.', retry: false, settings: true };
    case 'AI_CONSENT_REQUIRED':
      return { message: 'Se envían a Anthropic la pregunta y tu respuesta. Dalo por bueno en Ajustes para pedir explicaciones.', retry: false, settings: true };
    case 'AI_DAILY_LIMIT':
      return { message: 'Has llegado al límite de 30 explicaciones al día.', retry: false, settings: false };
    case 'NOT_WRONG':
      return { message: 'Esta respuesta ya es correcta.', retry: false, settings: false };
    case 'AI_REFUSED':
      return { message: 'Claude no ha podido explicar esta pregunta.', retry: false, settings: false };
    case 'AI_IN_PROGRESS':
      return { message: 'Ya estoy pidiendo la explicación de esta respuesta.', retry: false, settings: false };
    default:
      return aiErrorInfo(code, details, fallback);
  }
}
