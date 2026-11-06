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
