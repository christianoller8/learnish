/**
 * Celebration bus: turns `Rewards` (ARCHITECTURE §3.3) into an ordered list of events and delivers them
 * to the `CelebrationProvider`, which plays them one after another (§8.7).
 *
 * Event order is fixed: xp, sticker, badge (one per badge), perfect, challenge (one per challenge), goal, streak,
 * freeze, level-up.
 *
 * `holdCelebrations()` / `releaseCelebrations()` (ARCHITECTURE §0.2): FE-LEARN holds celebrations while a
 * mock exam is in progress and releases them when the final report opens. The held batches are merged:
 * XP is summed, stickers and badges are de-duplicated, and several level-ups become one.
 *
 * @typedef {{ x: number, y: number } | (() => ({ x: number, y: number } | Element | null)) | Element} Origin
 *
 * @typedef {{ type: 'xp', amount: number, total: number, items: { source: string, amount: number, labelEs: string }[], origin?: Origin }
 *   | { type: 'sticker', sticker: import('../api/types.js').Rewards['sticker'] }
 *   | { type: 'badge', badge: import('../api/types.js').BadgeUnlocked }
 *   | { type: 'perfect' }
 *   | { type: 'challenge', challenge: { weekStart: string, slot: number, kind: string, titleEs: string, xp: number } }
 *   | { type: 'goal', goal: import('../api/types.js').Rewards['dailyGoal'] }
 *   | { type: 'streak', streak: import('../api/types.js').Rewards['streak'] }
 *   | { type: 'freeze', freezes: number, streak: import('../api/types.js').Rewards['streak'] }
 *   | { type: 'level-up', level: number, previousLevel: number, title: string, xpTotal: number, xpForNextLevel: number|null, xpIntoLevel: number }} CelebrationEvent
 */

export const EVENT_ORDER = ['xp', 'sticker', 'badge', 'perfect', 'challenge', 'goal', 'streak', 'freeze', 'level-up'];

/**
 * Pure translation of a `Rewards` object into events.
 * @param {import('../api/types.js').Rewards|null|undefined} rewards
 * @param {{ perfect?: boolean, origin?: Origin }} [options]  `perfect`: all-correct first-attempt task (>= 6 questions)
 * @returns {CelebrationEvent[]}
 */
export function translateRewards(rewards, { perfect = false, origin } = {}) {
  if (!rewards) return [];
  /** @type {CelebrationEvent[]} */
  const events = [];
  if (rewards.xpGained > 0) {
    events.push({ type: 'xp', amount: rewards.xpGained, total: rewards.xpTotal, items: rewards.items ?? [], origin });
  }
  if (rewards.sticker) events.push({ type: 'sticker', sticker: rewards.sticker });
  for (const badge of rewards.badgesUnlocked ?? []) events.push({ type: 'badge', badge });
  if (perfect) events.push({ type: 'perfect' });
  for (const challenge of rewards.challengesCompleted ?? []) events.push({ type: 'challenge', challenge });
  if (rewards.dailyGoal?.justMet) events.push({ type: 'goal', goal: rewards.dailyGoal });
  if (rewards.streak?.extendedToday) events.push({ type: 'streak', streak: rewards.streak });
  if (rewards.streak?.freezeEarned) events.push({ type: 'freeze', freezes: rewards.streak.freezes ?? 0, streak: rewards.streak });
  if (rewards.level?.leveledUp) {
    events.push({
      type: 'level-up',
      level: rewards.level.level,
      previousLevel: rewards.level.previousLevel,
      title: rewards.level.title,
      xpTotal: rewards.xpTotal,
      xpForNextLevel: rewards.level.xpForNextLevel,
      xpIntoLevel: rewards.level.xpIntoLevel,
    });
  }
  return events;
}

/**
 * Merges events from several rewards (held during an exam) into one batch.
 * @param {CelebrationEvent[]} events
 * @returns {CelebrationEvent[]}
 */
export function mergeEvents(events) {
  /** @type {any} */
  let xp = null;
  const stickers = new Map();
  const badges = new Map();
  const challenges = new Map();
  let perfect = null;
  let goal = null;
  let streak = null;
  let freeze = null;
  /** @type {any} */
  let levelUp = null;

  for (const event of events) {
    switch (event.type) {
      case 'xp':
        xp = xp ? { ...xp, amount: xp.amount + event.amount, total: Math.max(xp.total, event.total), items: [...xp.items, ...event.items] } : { ...event };
        break;
      case 'sticker':
        stickers.set(event.sticker.number, event);
        break;
      case 'badge':
        badges.set(event.badge.id, event);
        break;
      case 'perfect':
        perfect = event;
        break;
      case 'challenge':
        challenges.set(`${event.challenge.weekStart}:${event.challenge.slot}`, event);
        break;
      case 'goal':
        goal ??= event;
        break;
      case 'streak':
        streak = event;
        break;
      case 'freeze':
        freeze = event;
        break;
      case 'level-up':
        levelUp = levelUp
          ? { ...event, previousLevel: Math.min(levelUp.previousLevel, event.previousLevel), level: Math.max(levelUp.level, event.level) }
          : { ...event };
        if (levelUp && event.level >= levelUp.level) levelUp = { ...levelUp, title: event.title, xpTotal: event.xpTotal, xpForNextLevel: event.xpForNextLevel, xpIntoLevel: event.xpIntoLevel };
        break;
      default:
        break;
    }
  }
  return [xp, ...stickers.values(), ...badges.values(), perfect, ...challenges.values(), goal, streak, freeze, levelUp].filter(Boolean);
}

/** Creates an independent bus (tests); the app uses the shared instance below. */
export function createCelebrationBus() {
  /** @type {Set<(events: CelebrationEvent[]) => void>} */
  const listeners = new Set();
  /** @type {CelebrationEvent[][]} */
  let pending = [];
  /** @type {CelebrationEvent[]} */
  let held = [];
  let holds = 0;

  function deliver(batch) {
    if (batch.length === 0) return;
    if (listeners.size === 0) {
      pending.push(batch);
      return;
    }
    listeners.forEach((listener) => listener(batch));
  }

  return {
    /**
     * Celebrates a `Rewards` object (what `useRewardingMutation` does for you).
     * @param {import('../api/types.js').Rewards|null|undefined} rewards
     * @param {{ perfect?: boolean, origin?: Origin }} [options]
     */
    celebrate(rewards, options) {
      const events = translateRewards(rewards, options);
      if (events.length === 0) return;
      if (holds > 0) held.push(...events);
      else deliver(events);
    },
    /** Retains celebrations (mock exam in progress). Calls nest. */
    holdCelebrations() {
      holds += 1;
    },
    /** Plays what was held as one merged batch (when the last hold is released). */
    releaseCelebrations() {
      if (holds === 0) return;
      holds -= 1;
      if (holds > 0) return;
      const batch = mergeEvents(held);
      held = [];
      deliver(batch);
    },
    isHeld: () => holds > 0,
    /**
     * Subscribes the player. Batches that arrived before are delivered immediately.
     * @param {(events: CelebrationEvent[]) => void} listener
     */
    subscribe(listener) {
      listeners.add(listener);
      const waiting = pending;
      pending = [];
      waiting.forEach((batch) => listener(batch));
      return () => listeners.delete(listener);
    },
  };
}

/** The app-wide bus. */
export const celebrationBus = createCelebrationBus();

/** Whether celebrations are being retained (a mock exam is in progress). */
export const isCelebrationHeld = () => celebrationBus.isHeld();

/** @type {typeof celebrationBus.celebrate} */
export const celebrate = (rewards, options) => celebrationBus.celebrate(rewards, options);
export const holdCelebrations = () => celebrationBus.holdCelebrations();
export const releaseCelebrations = () => celebrationBus.releaseCelebrations();
