import { createSoundEngine } from './engine.js';

/** The app-wide engine. CLI-SHELL calls `soundEngine.unlock()` on the first pointerdown/keydown. */
export const soundEngine = createSoundEngine();
