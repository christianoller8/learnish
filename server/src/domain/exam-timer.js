// Exam timer with timestamps (ARCHITECTURE §6.10). State: { remainingMs, endsAt | null, lastTickAt | null }.
// All functions are pure and return a new state.

export function createTimer(totalMs) {
  return { remainingMs: totalMs, endsAt: null, lastTickAt: null };
}

export function isRunning(timer) {
  return timer.endsAt !== null;
}

/** Time left now, whether running or paused. */
export function remainingMs(timer, now) {
  return isRunning(timer) ? Math.max(0, timer.endsAt - now) : timer.remainingMs;
}

export function start(timer, now) {
  return { remainingMs: timer.remainingMs, endsAt: now + timer.remainingMs, lastTickAt: now };
}

export const resume = start;

export function heartbeat(timer, now) {
  if (!isRunning(timer)) return timer;
  return { remainingMs: Math.max(0, timer.endsAt - now), endsAt: timer.endsAt, lastTickAt: now };
}

export function pause(timer, now) {
  if (!isRunning(timer)) return timer;
  return { remainingMs: Math.max(0, timer.endsAt - now), endsAt: null, lastTickAt: timer.lastTickAt };
}

/**
 * After closing or reloading the app a running timer comes back paused, charging only up to
 * the last heartbeat (the gift is at most one heartbeat interval).
 */
export function settleOnLoad(timer) {
  if (!isRunning(timer)) return timer;
  return { remainingMs: Math.max(0, timer.endsAt - timer.lastTickAt), endsAt: null, lastTickAt: timer.lastTickAt };
}

/** The client heartbeats every 5 s; a gap of three beats (never under 45 s) means the page is gone. */
export const STALE_HEARTBEAT_MS = 45_000;

/** True when a running timer has not been heard from for longer than STALE_HEARTBEAT_MS. */
export function isStale(timer, now) {
  return isRunning(timer) && now - timer.lastTickAt > STALE_HEARTBEAT_MS;
}

export function isExpired(timer, now) {
  return isRunning(timer) ? now >= timer.endsAt : timer.remainingMs === 0;
}
