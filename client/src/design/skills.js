/**
 * The five scoring components in their fixed official order (DESIGN.md §3.3).
 * The UI never deduces a component from a task type: it always comes in the data.
 * @typedef {'reading'|'use-of-english'|'writing'|'listening'|'speaking'} ComponentId
 */

/** @type {Record<ComponentId, { id: ComponentId, label: string, shape: 'square'|'diamond'|'triangle'|'circle'|'capsule', cssKey: string }>} */
export const SKILLS = {
  reading: { id: 'reading', label: 'Reading', shape: 'square', cssKey: 'reading' },
  'use-of-english': { id: 'use-of-english', label: 'Use of English', shape: 'diamond', cssKey: 'uoe' },
  writing: { id: 'writing', label: 'Writing', shape: 'triangle', cssKey: 'writing' },
  listening: { id: 'listening', label: 'Listening', shape: 'circle', cssKey: 'listening' },
  speaking: { id: 'speaking', label: 'Speaking', shape: 'capsule', cssKey: 'speaking' },
};

/** Official, never reordered. */
export const SKILL_ORDER = /** @type {ComponentId[]} */ (['reading', 'use-of-english', 'writing', 'listening', 'speaking']);

/** @param {string} id */
export function skillMeta(id) {
  return SKILLS[/** @type {ComponentId} */ (id)] ?? SKILLS.reading;
}

/** CSS custom property helpers (a component's colour / tint / sticker face / face ink). */
export const skillVar = (id) => `var(--skill-${skillMeta(id).cssKey})`;
export const skillTintVar = (id) => `var(--skill-${skillMeta(id).cssKey}-tint)`;
export const faceVar = (id) => `var(--face-${skillMeta(id).cssKey})`;
export const onFaceVar = (id) => `var(--on-face-${skillMeta(id).cssKey})`;
