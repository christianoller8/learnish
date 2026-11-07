import { describe, expect, it, vi } from 'vitest';
import { EVENT_ORDER, createCelebrationBus, mergeEvents, translateRewards } from './bus.js';

/** A full Rewards object with sensible defaults; override per test. */
function rewards(overrides = {}) {
  return {
    xpGained: 0,
    xpTotal: 100,
    items: [],
    level: { level: 3, title: 'Curioso', xpIntoLevel: 10, xpForNextLevel: 200, progress: 0.05, leveledUp: false, previousLevel: 3 },
    badgesUnlocked: [],
    sticker: null,
    streak: { current: 4, longest: 4, extendedToday: false },
    dailyGoal: { goalXp: 50, todayXp: 20, met: false, justMet: false },
    ...overrides,
  };
}
const badge = (id) => ({ id, name: id, descriptionEs: 'd', icon: 'star', tier: 'bronze', xp: 25 });
const sticker = (number) => ({ number, taskId: `t${number}`, pageId: 'rue.p1', pageTitleEs: 'Part 1', component: 'reading', score: 7, maxScore: 8 });

describe('translateRewards', () => {
  it('returns nothing for null/undefined or an empty reward', () => {
    expect(translateRewards(null)).toEqual([]);
    expect(translateRewards(undefined)).toEqual([]);
    expect(translateRewards(rewards())).toEqual([]);
  });

  it('emits events in the fixed order xp, sticker, badge, goal, streak, level-up', () => {
    const events = translateRewards(
      rewards({
        xpGained: 40,
        items: [{ source: 'first_attempt', amount: 40, labelEs: '4 aciertos' }],
        sticker: sticker(2),
        badgesUnlocked: [badge('first-steps'), badge('sharp')],
        dailyGoal: { goalXp: 50, todayXp: 55, met: true, justMet: true },
        streak: { current: 5, longest: 5, extendedToday: true },
        level: { level: 4, title: 'Voz segura', xpIntoLevel: 5, xpForNextLevel: 300, progress: 0.01, leveledUp: true, previousLevel: 3 },
      }),
    );
    expect(events.map((e) => e.type)).toEqual(['xp', 'sticker', 'badge', 'badge', 'goal', 'streak', 'level-up']);
    expect(events[0]).toMatchObject({ amount: 40, total: 100 });
    expect(events[1].sticker.number).toBe(2);
    expect(events[6]).toMatchObject({ level: 4, previousLevel: 3, title: 'Voz segura', xpTotal: 100 });
  });

  it('adds challenge events after perfect and before goal, and a freeze event after streak (R11, R20)', () => {
    const events = translateRewards(
      rewards({
        xpGained: 60,
        sticker: sticker(2),
        challengesCompleted: [
          { weekStart: '2026-11-02', slot: 1, kind: 'answers', titleEs: 'Responde 60 preguntas', xp: 60 },
          { weekStart: '2026-11-02', slot: 3, kind: 'goal_days', titleEs: 'Cumple el objetivo diario 4 días', xp: 60 },
        ],
        dailyGoal: { goalXp: 50, todayXp: 55, met: true, justMet: true },
        streak: { current: 7, longest: 7, extendedToday: true, freezes: 1, freezeEarned: true },
        level: { level: 4, title: 'Voz segura', xpIntoLevel: 5, xpForNextLevel: 300, progress: 0.01, leveledUp: true, previousLevel: 3 },
      }),
      { perfect: true },
    );
    expect(events.map((e) => e.type)).toEqual(['xp', 'sticker', 'perfect', 'challenge', 'challenge', 'goal', 'streak', 'freeze', 'level-up']);
    expect(events[3].challenge).toMatchObject({ slot: 1, titleEs: 'Responde 60 preguntas', xp: 60 });
    expect(events[7]).toMatchObject({ type: 'freeze', freezes: 1 });
  });

  it('gives no freeze event when a protector was not earned', () => {
    const events = translateRewards(rewards({ streak: { current: 7, longest: 7, extendedToday: true, freezes: 1, freezeEarned: false } }));
    expect(events.map((e) => e.type)).toEqual(['streak']);
  });

  it('exports the fixed event order', () => {
    expect(EVENT_ORDER).toEqual(['xp', 'sticker', 'badge', 'perfect', 'challenge', 'goal', 'streak', 'freeze', 'level-up']);
  });

  it('skips xp when nothing was gained and goal when it was not just met', () => {
    const events = translateRewards(rewards({ xpGained: 0, dailyGoal: { goalXp: 50, todayXp: 60, met: true, justMet: false } }));
    expect(events).toEqual([]);
  });

  it('adds a perfect-task event after the sticker when asked', () => {
    const events = translateRewards(rewards({ xpGained: 10, sticker: sticker(3) }), { perfect: true });
    expect(events.map((e) => e.type)).toEqual(['xp', 'sticker', 'perfect']);
  });

  it('forwards the origin to the xp event', () => {
    const origin = { x: 10, y: 20 };
    const [event] = translateRewards(rewards({ xpGained: 5 }), { origin });
    expect(event.origin).toBe(origin);
  });
});

describe('mergeEvents (held celebrations)', () => {
  it('sums xp, keeps distinct stickers and badges, one goal, the latest streak', () => {
    const a = translateRewards(
      rewards({ xpGained: 30, xpTotal: 130, sticker: sticker(1), badgesUnlocked: [badge('b1')], dailyGoal: { goalXp: 50, todayXp: 50, met: true, justMet: true }, streak: { current: 1, longest: 1, extendedToday: true } }),
    );
    const b = translateRewards(
      rewards({ xpGained: 20, xpTotal: 150, sticker: sticker(2), badgesUnlocked: [badge('b1'), badge('b2')], streak: { current: 2, longest: 2, extendedToday: true } }),
    );
    const merged = mergeEvents([...a, ...b]);
    expect(merged.find((e) => e.type === 'xp')).toMatchObject({ amount: 50, total: 150 });
    expect(merged.filter((e) => e.type === 'sticker').map((e) => e.sticker.number)).toEqual([1, 2]);
    expect(merged.filter((e) => e.type === 'badge').map((e) => e.badge.id)).toEqual(['b1', 'b2']);
    expect(merged.filter((e) => e.type === 'goal')).toHaveLength(1);
    expect(merged.find((e) => e.type === 'streak').streak.current).toBe(2);
  });

  it('keeps each challenge once and the latest freeze when merging', () => {
    const challenge = { weekStart: '2026-11-02', slot: 2, kind: 'minutes', titleEs: 'Estudia 60 minutos', xp: 60 };
    const a = translateRewards(rewards({ challengesCompleted: [challenge], streak: { current: 7, longest: 7, extendedToday: true, freezes: 1, freezeEarned: true } }));
    const b = translateRewards(rewards({ challengesCompleted: [challenge, { ...challenge, slot: 3 }], streak: { current: 14, longest: 14, extendedToday: true, freezes: 2, freezeEarned: true } }));
    const merged = mergeEvents([...a, ...b]);
    expect(merged.filter((e) => e.type === 'challenge').map((e) => e.challenge.slot)).toEqual([2, 3]);
    expect(merged.filter((e) => e.type === 'freeze')).toHaveLength(1);
    expect(merged.find((e) => e.type === 'freeze').freezes).toBe(2);
    expect(merged.map((e) => e.type)).toEqual(['challenge', 'challenge', 'streak', 'freeze']);
  });

  it('collapses several level-ups into one from the first previous level to the last level', () => {
    const levelUp = (from, to, title) =>
      translateRewards(rewards({ level: { level: to, title, xpIntoLevel: 0, xpForNextLevel: 100, progress: 0, leveledUp: true, previousLevel: from } }));
    const merged = mergeEvents([...levelUp(3, 4, 'Cuatro'), ...levelUp(4, 5, 'Cinco')]);
    const ups = merged.filter((e) => e.type === 'level-up');
    expect(ups).toHaveLength(1);
    expect(ups[0]).toMatchObject({ previousLevel: 3, level: 5, title: 'Cinco' });
  });

  it('keeps the fixed order after merging', () => {
    const merged = mergeEvents([
      ...translateRewards(rewards({ level: { level: 4, title: 'x', xpIntoLevel: 0, xpForNextLevel: 1, progress: 0, leveledUp: true, previousLevel: 3 } })),
      ...translateRewards(rewards({ xpGained: 5, sticker: sticker(9) })),
    ]);
    expect(merged.map((e) => e.type)).toEqual(['xp', 'sticker', 'level-up']);
  });
});

describe('createCelebrationBus', () => {
  it('delivers translated events to a subscriber as one batch', () => {
    const bus = createCelebrationBus();
    const listener = vi.fn();
    bus.subscribe(listener);
    bus.celebrate(rewards({ xpGained: 10, sticker: sticker(1) }));
    expect(listener).toHaveBeenCalledTimes(1);
    expect(listener.mock.calls[0][0].map((e) => e.type)).toEqual(['xp', 'sticker']);
  });

  it('does not call the listener for empty rewards', () => {
    const bus = createCelebrationBus();
    const listener = vi.fn();
    bus.subscribe(listener);
    bus.celebrate(rewards());
    expect(listener).not.toHaveBeenCalled();
  });

  it('buffers batches until someone subscribes', () => {
    const bus = createCelebrationBus();
    bus.celebrate(rewards({ xpGained: 10 }));
    const listener = vi.fn();
    bus.subscribe(listener);
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it('holds batches and releases them merged in a single batch', () => {
    const bus = createCelebrationBus();
    const listener = vi.fn();
    bus.subscribe(listener);
    bus.holdCelebrations();
    expect(bus.isHeld()).toBe(true);
    bus.celebrate(rewards({ xpGained: 10, xpTotal: 110 }));
    bus.celebrate(rewards({ xpGained: 15, xpTotal: 125 }));
    expect(listener).not.toHaveBeenCalled();
    bus.releaseCelebrations();
    expect(bus.isHeld()).toBe(false);
    expect(listener).toHaveBeenCalledTimes(1);
    expect(listener.mock.calls[0][0]).toHaveLength(1);
    expect(listener.mock.calls[0][0][0]).toMatchObject({ type: 'xp', amount: 25, total: 125 });
  });

  it('nested holds only release when the last one is released', () => {
    const bus = createCelebrationBus();
    const listener = vi.fn();
    bus.subscribe(listener);
    bus.holdCelebrations();
    bus.holdCelebrations();
    bus.celebrate(rewards({ xpGained: 5 }));
    bus.releaseCelebrations();
    expect(listener).not.toHaveBeenCalled();
    bus.releaseCelebrations();
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it('release without a hold is harmless and nothing is emitted for an empty hold', () => {
    const bus = createCelebrationBus();
    const listener = vi.fn();
    bus.subscribe(listener);
    expect(() => bus.releaseCelebrations()).not.toThrow();
    bus.holdCelebrations();
    bus.releaseCelebrations();
    expect(listener).not.toHaveBeenCalled();
  });

  it('unsubscribe stops delivery', () => {
    const bus = createCelebrationBus();
    const listener = vi.fn();
    const off = bus.subscribe(listener);
    off();
    bus.celebrate(rewards({ xpGained: 10 }));
    expect(listener).not.toHaveBeenCalled();
  });
});
