/**
 * Writing self-assessment: the four official B2 First criteria, scored 0-5 (ARCHITECTURE §5.10). Band
 * descriptors paraphrase the public Cambridge scale for bands 5, 3 and 1; the bands in between say so.
 *
 * @typedef {{ id: string, name: string, question: string, bands: Record<number, string> }} Criterion
 */

/** @type {Criterion[]} */
export const WRITING_CRITERIA = [
  {
    id: 'content',
    name: 'Content',
    question: '¿Has tratado todos los puntos de la tarea y el lector queda bien informado?',
    bands: {
      5: 'Todos los puntos están cubiertos con detalle y el lector queda totalmente informado.',
      3: 'Casi todos los puntos están cubiertos; puede haber alguna omisión o algo irrelevante, pero el lector queda informado en general.',
      1: 'Faltan puntos importantes o hay mucho contenido irrelevante; el lector queda poco informado.',
      0: 'No alcanza la descripción de la banda 1.',
    },
  },
  {
    id: 'communicativeAchievement',
    name: 'Communicative Achievement',
    question: '¿El registro, el formato y el propósito son los adecuados para el lector?',
    bands: {
      5: 'Usa las convenciones del género con naturalidad, mantiene la atención del lector y comunica ideas simples y complejas.',
      3: 'Usa las convenciones del género con acierto razonable, mantiene la atención del lector y comunica ideas sencillas.',
      1: 'Usa las convenciones del género de forma limitada y el efecto sobre el lector es mínimo.',
      0: 'No alcanza la descripción de la banda 1.',
    },
  },
  {
    id: 'organisation',
    name: 'Organisation',
    question: '¿El texto está bien organizado, con párrafos y conectores?',
    bands: {
      5: 'Texto bien organizado y coherente, con variedad de conectores y recursos de cohesión.',
      3: 'Texto organizado y coherente, con conectores básicos y algunos recursos de cohesión.',
      1: 'Texto con poca organización; conectores muy básicos o ausentes.',
      0: 'No alcanza la descripción de la banda 1.',
    },
  },
  {
    id: 'language',
    name: 'Language',
    question: '¿La gramática y el vocabulario son variados y correctos?',
    bands: {
      5: 'Buena gama de vocabulario y estructuras, con errores poco frecuentes que no dificultan la comprensión.',
      3: 'Vocabulario y estructuras suficientes; hay errores, pero no impiden entender el texto.',
      1: 'Vocabulario y estructuras básicos; los errores a veces dificultan la comprensión.',
      0: 'No alcanza la descripción de la banda 1.',
    },
  },
];

/**
 * Descriptor for a band; 4 and 2 are described as between two bands.
 * @param {Criterion} criterion
 * @param {number} band 0-5
 */
export function bandText(criterion, band) {
  if (criterion.bands[band]) return criterion.bands[band];
  if (band === 4) return 'Entre la banda 5 y la 3: más cerca de una u otra según cuántos de sus rasgos cumples.';
  if (band === 2) return 'Entre la banda 3 y la 1: más cerca de una u otra según cuántos de sus rasgos cumples.';
  return '';
}

/** Sum of the given scores (Writing: 0-20). @param {Record<string, number>} scores */
export function writingTotal(scores) {
  return Object.values(scores ?? {}).reduce((sum, value) => sum + (Number.isInteger(value) ? value : 0), 0);
}

/** True when every criterion has an integer score (0 counts). */
export function allScored(scores, criteria) {
  return criteria.every((c) => Number.isInteger(scores?.[c.id]));
}
