// The five official components of the exam score (ARCHITECTURE §6.1).

export const COMPONENT_IDS = ['reading', 'use-of-english', 'writing', 'listening', 'speaking'];

export const COMPONENT_LABELS = {
  reading: 'Reading',
  'use-of-english': 'Use of English',
  writing: 'Writing',
  listening: 'Listening',
  speaking: 'Speaking',
};

/** Raw maximum of each component in a full mock exam. */
export const COMPONENT_MAX = { reading: 42, 'use-of-english': 28, writing: 40, listening: 30, speaking: 60 };

/** Components made of automatically graded questions. */
export const OBJECTIVE_COMPONENTS = ['reading', 'use-of-english', 'listening'];

const COMPONENT_BY_TYPE = {
  'rue.p1': 'reading',
  'rue.p2': 'use-of-english',
  'rue.p3': 'use-of-english',
  'rue.p4': 'use-of-english',
  'rue.p5': 'reading',
  'rue.p6': 'reading',
  'rue.p7': 'reading',
  drill: 'use-of-english',
  'writing.p1': 'writing',
  'writing.p2': 'writing',
  'listening.p1': 'listening',
  'listening.p2': 'listening',
  'listening.p3': 'listening',
  'listening.p4': 'listening',
  'speaking.p1': 'speaking',
  'speaking.p2': 'speaking',
  'speaking.p3': 'speaking',
  'speaking.p4': 'speaking',
};

/** @param {string} type task type */
export function componentOfType(type) {
  const component = COMPONENT_BY_TYPE[type];
  if (!component) throw new Error(`Unknown task type "${type}"`);
  return component;
}

/** Paper of a task type; a drill belongs to the Reading and Use of English paper. */
export function paperOfType(type) {
  if (!(type in COMPONENT_BY_TYPE)) throw new Error(`Unknown task type "${type}"`);
  return type === 'drill' ? 'rue' : type.split('.')[0];
}

export function isObjectiveType(type) {
  return OBJECTIVE_COMPONENTS.includes(componentOfType(type));
}

const TYPE_NAMES_ES = {
  'rue.p1': 'Parte 1 · Cloze de opción múltiple',
  'rue.p2': 'Parte 2 · Cloze abierto',
  'rue.p3': 'Parte 3 · Formación de palabras',
  'rue.p4': 'Parte 4 · Transformaciones con palabra clave',
  'rue.p5': 'Parte 5 · Opción múltiple de texto largo',
  'rue.p6': 'Parte 6 · Frases eliminadas',
  'rue.p7': 'Parte 7 · Emparejamiento múltiple',
  drill: 'Mini-test de gramática',
  'writing.p1': 'Writing parte 1 · Ensayo',
  'writing.p2': 'Writing parte 2 · Artículo, correo, carta, informe o reseña',
  'listening.p1': 'Listening parte 1 · Extractos breves',
  'listening.p2': 'Listening parte 2 · Completar frases',
  'listening.p3': 'Listening parte 3 · Emparejar hablantes',
  'listening.p4': 'Listening parte 4 · Entrevista',
  'speaking.p1': 'Speaking parte 1 · Entrevista',
  'speaking.p2': 'Speaking parte 2 · Describir y comparar',
  'speaking.p3': 'Speaking parte 3 · Tarea colaborativa',
  'speaking.p4': 'Speaking parte 4 · Discusión',
};

/** Spanish name of a task type. */
export function typeNameEs(type) {
  return TYPE_NAMES_ES[type] ?? type;
}

const TYPE_DESCRIPTIONS_ES = {
  'rue.p1': 'Elige la palabra que mejor encaja en cada hueco del texto.',
  'rue.p2': 'Completa cada hueco con una sola palabra.',
  'rue.p3': 'Forma la palabra que encaja a partir de la palabra dada.',
  'rue.p4': 'Reescribe la frase con la palabra clave sin cambiarla.',
  'rue.p5': 'Lee un texto largo y contesta preguntas de opción múltiple.',
  'rue.p6': 'Coloca en el texto las frases que faltan.',
  'rue.p7': 'Relaciona cada afirmación con la sección del texto.',
  drill: 'Preguntas cortas para practicar un punto de gramática.',
  'writing.p1': 'Escribe un ensayo con las dos ideas dadas y una tuya.',
  'writing.p2': 'Escribe un artículo, correo, carta, informe o reseña.',
  'listening.p1': 'Escucha ocho extractos breves y elige la respuesta.',
  'listening.p2': 'Completa las frases con lo que oyes en el monólogo.',
  'listening.p3': 'Relaciona a cada hablante con la opción que corresponde.',
  'listening.p4': 'Escucha una entrevista y contesta preguntas.',
  'speaking.p1': 'Contesta preguntas personales del examinador.',
  'speaking.p2': 'Compara dos escenas y contesta una pregunta.',
  'speaking.p3': 'Habla con tu compañero y llegad a una decisión.',
  'speaking.p4': 'Comenta con el examinador el tema de la parte 3.',
};

/** Short Spanish description of a task type. */
export function typeDescriptionEs(type) {
  return TYPE_DESCRIPTIONS_ES[type] ?? '';
}
