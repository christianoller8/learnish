import { plural } from '../../lib/utils/plural.js';

/**
 * Message and next step for each failure of the AI feedback flow (ARCHITECTURE §6.11 and §7.2).
 * @param {string} code  `ApiError.code`
 * @param {{ retryAfterSeconds?: number } | undefined} [details]
 * @param {string} [fallback]  server message, used for codes we do not know
 * @returns {{ message: string, retry: boolean, settings: boolean }}
 *   `retry`: trying again may work; `settings`: the fix is in Ajustes (key or consent)
 */
export function aiErrorInfo(code, details, fallback) {
  switch (code) {
    case 'AI_KEY_INVALID':
      return { message: 'La clave de API no es válida o no tiene permisos.', retry: false, settings: true };
    case 'AI_KEY_MISSING':
      return { message: 'Guarda tu clave de API en Ajustes para pedir correcciones.', retry: false, settings: true };
    case 'AI_CONSENT_REQUIRED':
      return { message: 'Tu texto se enviará a Anthropic para corregirlo. Dalo por bueno en Ajustes.', retry: false, settings: true };
    case 'AI_BILLING':
      return { message: 'Tu cuenta de Anthropic no tiene saldo disponible.', retry: false, settings: false };
    case 'AI_UNAVAILABLE':
      return { message: fallback || 'Claude está saturado ahora mismo; inténtalo más tarde.', retry: true, settings: false };
    case 'AI_RATE_LIMITED': {
      const seconds = details?.retryAfterSeconds;
      const wait = seconds ? plural(Math.max(1, Math.ceil(seconds / 60)), 'minuto', 'minutos') : 'unos minutos';
      return { message: `Demasiadas peticiones; prueba en ${wait}.`, retry: true, settings: false };
    }
    case 'AI_OFFLINE':
      return { message: 'No hay conexión con Anthropic. Revisa tu Internet.', retry: true, settings: false };
    case 'AI_REFUSED':
      return { message: 'Claude no ha podido corregir este texto.', retry: false, settings: false };
    case 'AI_BAD_RESPONSE':
      return { message: 'La respuesta llegó incompleta; vuelve a intentarlo.', retry: true, settings: false };
    case 'AI_IN_PROGRESS':
      return { message: 'Ya hay una corrección en curso para esta entrega.', retry: false, settings: false };
    case 'AI_DAILY_LIMIT':
      return { message: 'Has llegado al límite de 20 correcciones de hoy. Mañana podrás pedir más.', retry: false, settings: false };
    case 'NETWORK':
      return { message: 'No puedo conectar con LEARNISH. ¿Sigue abierta la ventana negra?', retry: true, settings: false };
    case 'TIMEOUT':
      return { message: 'La corrección tarda más de lo normal. Puede que siga en marcha: vuelve a abrir la entrega en un minuto.', retry: true, settings: false };
    default:
      return { message: fallback || 'No he podido pedir el feedback ahora mismo.', retry: true, settings: false };
  }
}
