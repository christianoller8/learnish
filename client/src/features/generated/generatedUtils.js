import { ApiError, errorMessage } from '../../lib/api/errors.js';
import { plural } from '../../lib/utils/plural.js';

/** Pure helpers of the AI-generated practice pages (MEJORAS R18). */

/** The parts Claude can write, in exam order. The component comes from the part, never from the title. */
export const GENERATION_TYPES = [
  { value: 'rue.p1', component: 'use-of-english', label: 'Parte 1 · Cloze de opción múltiple', hint: '8 huecos, cuatro opciones cada uno.' },
  { value: 'rue.p2', component: 'use-of-english', label: 'Parte 2 · Cloze abierto', hint: '8 huecos que se completan con una palabra.' },
  { value: 'rue.p3', component: 'use-of-english', label: 'Parte 3 · Formación de palabras', hint: '8 palabras que hay que derivar de una raíz.' },
  { value: 'rue.p4', component: 'use-of-english', label: 'Parte 4 · Transformaciones con palabra clave', hint: '6 frases que se reescriben con una palabra dada.' },
  { value: 'rue.p5', component: 'reading', label: 'Reading Parte 5 · Comprensión lectora', hint: 'Un texto largo y 6 preguntas de opción múltiple.' },
];

export const DIFFICULTIES = [
  { value: 1, label: 'B1+' },
  { value: 2, label: 'B2' },
  { value: 3, label: 'B2+' },
];

/** @param {string} value */
export function typeInfo(value) {
  return GENERATION_TYPES.find((t) => t.value === value) ?? { value, component: 'reading', label: value, hint: '' };
}

/** Generations left today, or null when the server did not say. */
export function usageLeft(usage) {
  if (!usage) return null;
  return Math.max(0, usage.dailyLimit - usage.usedToday);
}

const COST = '≈ 0,05–0,30 US$';

/** The line under the form button: the cost and what is left today. */
export function costLine(usage) {
  const left = usageLeft(usage);
  if (left == null) return `${COST} por ejercicio`;
  if (left === 0) return `Has generado los ${usage.dailyLimit} de hoy. Vuelve mañana.`;
  return `${COST} · ${left === 1 ? 'te queda 1' : `te quedan ${left}`} hoy`;
}

const TOPIC_MAX = 60;

/**
 * @param {string} raw
 * @returns {{ ok: true, value: string|undefined } | { ok: false, error: string }}
 */
export function normalizeTopic(raw) {
  const value = String(raw ?? '').trim();
  if (value.length > TOPIC_MAX) return { ok: false, error: `El tema admite como máximo ${TOPIC_MAX} caracteres.` };
  return { ok: true, value: value || undefined };
}

/** The pill of a list row: unchecked by default, "Marcado" once the user flagged it. */
export function statusPill(status) {
  return status === 'flagged' ? { kind: 'progress', label: 'Marcado' } : { kind: 'new', label: 'Generado por IA · sin revisar' };
}

/** @param {{ sessions: number, completedSessions: number, bestScore: number|null, bestMax: number|null }} progress */
export function bestScoreText(progress) {
  if (progress.bestScore != null && progress.bestMax != null) return `Mejor nota: ${progress.bestScore} de ${progress.bestMax}`;
  return progress.sessions > 0 ? 'Sin terminar' : 'Sin jugar';
}

/**
 * What to tell the user when generating fails, and what kind of help to offer.
 * @param {unknown} error
 * @returns {{ kind: 'settings'|'wait'|'limit'|'invalid'|'other', text: string, issues?: string[] }}
 */
export function generationError(error) {
  const code = error instanceof ApiError ? error.code : null;
  switch (code) {
    case 'AI_KEY_MISSING':
      return { kind: 'settings', text: 'Para generar ejercicios, añade tu clave en Ajustes.' };
    case 'AI_CONSENT_REQUIRED':
      return { kind: 'settings', text: 'Para generar ejercicios, acepta en Ajustes que se envíen peticiones a Anthropic.' };
    case 'AI_IN_PROGRESS':
      return { kind: 'wait', text: 'Ya hay un ejercicio generándose. Espera unos minutos y vuelve a intentarlo.' };
    case 'AI_DAILY_LIMIT':
      return { kind: 'limit', text: 'Has llegado al límite de ejercicios generados de hoy.' };
    case 'AI_BAD_RESPONSE': {
      const issues = Array.isArray(/** @type {any} */ (error).details?.issues) ? /** @type {any} */ (error).details.issues.slice(0, 5) : [];
      return { kind: 'invalid', text: 'Claude no ha escrito un ejercicio válido. Prueba otra vez.', issues };
    }
    default:
      return { kind: 'other', text: errorMessage(error) };
  }
}

/** "3 de hoy" style helper for the list header. */
export const usageText = (usage) => (usage ? `${plural(usage.usedToday, 'generado', 'generados')} hoy de ${usage.dailyLimit}` : '');
