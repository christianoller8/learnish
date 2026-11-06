// Daily goal (ARCHITECTURE §6.7).

export const GOAL_BONUS = 15;
export const DEFAULT_GOAL_XP = 50;

export function isValidGoal(value) {
  return Number.isInteger(value) && value >= 10 && value <= 200 && value % 10 === 0;
}

/** Nearest valid goal (10-200 in steps of 10). */
export function clampGoal(value) {
  return Math.min(200, Math.max(10, Math.round(value / 10) * 10));
}

/**
 * @param {{ goalXp: number, todayXp: number, alreadyMet: boolean }} input
 *   `todayXp` does not include the bonus itself; `alreadyMet` is the stored flag of today.
 */
export function goalProgress({ goalXp, todayXp, alreadyMet }) {
  const reached = todayXp >= goalXp;
  return { goalXp, todayXp, met: alreadyMet || reached, justMet: !alreadyMet && reached };
}
