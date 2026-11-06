/**
 * Speaking self-assessment: the five official B2 First criteria, 0-5 each (ARCHITECTURE §5.12, §6.10).
 * Band descriptors paraphrase the public Cambridge scale for bands 5, 3 and 1.
 * @type {import('../writing/rubric.js').Criterion[]}
 */
export const SPEAKING_CRITERIA = [
  {
    id: 'grammarVocabulary',
    name: 'Grammar and Vocabulary',
    question: '¿Usas estructuras y vocabulario variados y correctos?',
    bands: {
      5: 'Buen control de estructuras sencillas y complejas, vocabulario amplio y apropiado; los errores son poco frecuentes.',
      3: 'Control razonable de estructuras sencillas y vocabulario suficiente para temas conocidos; hay errores que no impiden entender.',
      1: 'Control limitado de estructuras sencillas y vocabulario básico; los errores son frecuentes.',
      0: 'No alcanza la descripción de la banda 1.',
    },
  },
  {
    id: 'discourseManagement',
    name: 'Discourse Management',
    question: '¿Tus intervenciones son largas, coherentes y bien enlazadas?',
    bands: {
      5: 'Habla con extensión y sin esfuerzo aparente; ideas bien organizadas y variedad de conectores.',
      3: 'Intervenciones de cierta extensión, ideas organizadas con conectores básicos; algunas pausas.',
      1: 'Frases cortas con poca conexión entre ideas y pausas largas.',
      0: 'No alcanza la descripción de la banda 1.',
    },
  },
  {
    id: 'pronunciation',
    name: 'Pronunciation',
    question: '¿Se te entiende bien: sonidos, acentuación y entonación?',
    bands: {
      5: 'Pronunciación clara y natural, con acentuación y entonación adecuadas; el acento no afecta a la comprensión.',
      3: 'Se te entiende en general; algunos fallos de sonidos o acentuación pueden exigir esfuerzo al oyente.',
      1: 'Se te entiende con dificultad; los fallos de sonidos y acentuación son frecuentes.',
      0: 'No alcanza la descripción de la banda 1.',
    },
  },
  {
    id: 'interactiveCommunication',
    name: 'Interactive Communication',
    question: '¿Reaccionas y colaboras con tu compañero y con el examinador?',
    bands: {
      5: 'Inicia y responde con naturalidad, mantiene la conversación y negocia con soltura.',
      3: 'Inicia y responde con razonable soltura; necesita algo de ayuda para mantener el intercambio.',
      1: 'Responde con dificultad y necesita ayuda constante; la interacción es mínima.',
      0: 'No alcanza la descripción de la banda 1.',
    },
  },
  {
    id: 'globalAchievement',
    name: 'Global Achievement',
    question: 'Impresión general: ¿cómo de bien comunicas en conjunto?',
    bands: {
      5: 'Comunica con eficacia casi todo el tiempo y con muy buena gama de lengua.',
      3: 'Comunica de forma adecuada en temas conocidos, con alguna vacilación.',
      1: 'Comunica de forma básica y con vacilaciones frecuentes.',
      0: 'No alcanza la descripción de la banda 1.',
    },
  },
];

/**
 * Raw Speaking score out of 60: `2·(GV + DM + P + IC) + 4·GA`.
 * @param {Record<string, number>} scores
 */
export function speakingRaw(scores) {
  const v = (id) => (Number.isInteger(scores?.[id]) ? scores[id] : 0);
  return 2 * (v('grammarVocabulary') + v('discourseManagement') + v('pronunciation') + v('interactiveCommunication')) + 4 * v('globalAchievement');
}
