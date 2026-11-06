import { holdCelebrations, releaseCelebrations } from '../../lib/celebrations/bus.js';

/** Sessions whose celebrations are held. The bus counts holds, so each session may hold (and release) only once. */
const held = new Set();

/** Holds the celebrations for an exam session; calling it again for the same session does nothing. */
export function holdForExam(sessionId) {
  if (held.has(sessionId)) return;
  held.add(sessionId);
  holdCelebrations();
}

/** Releases the hold of an exam session; idempotent, so the runner, the report and any unmount can all call it. */
export function releaseForExam(sessionId) {
  if (!held.delete(sessionId)) return;
  releaseCelebrations();
}
