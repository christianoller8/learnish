// What CONTRACTS leaves in place for SRV-CORE and SRV-AI (MEJORAS §2.7): neutral values and stub services.
import { describe, expect, it } from 'vitest';
import { makeEnv } from './helpers.js';

const errorOf = async (fn) => {
  try {
    await fn();
  } catch (error) {
    return error;
  }
  return null;
};

describe('neutral values of the v2.1 responses', () => {
  it('gamification overview has no freezes and no frozen days', () => {
    const env = makeEnv();
    const overview = env.services.gamification.overview();
    expect(overview.streak.freezes).toEqual({ available: 0, max: 2, nextAtStreak: null, frozenDays: [], lastUsedDay: null });
    expect(overview.week.days.length).toBeGreaterThan(0);
    for (const day of overview.week.days) expect(day.frozen).toBe(false);
  });

  it('rewards carry the freeze counters and no completed challenges', () => {
    const env = makeEnv();
    const rewards = env.adapters.uow.transaction(() => env.services.gamification.apply({}, [{ source: 'theory_read', amount: 5, idempotencyKey: 'theory_read:x' }]));
    expect(rewards.streak).toMatchObject({ freezes: 0, freezeEarned: false });
    expect(rewards.challengesCompleted).toEqual([]);
  });

  it('settleStreak uses no freeze', () => {
    const env = makeEnv();
    expect(env.services.gamification.settleStreak('2026-11-05')).toEqual({ used: [] });
  });

  it('search answers with no corrected query', () => {
    const env = makeEnv();
    expect(env.services.search.search('conditionals').correctedQuery).toBeNull();
    expect(env.services.search.search('zzzzqqq').correctedQuery).toBeNull();
  });

  it('a curated task comes with origin content and no generated block', () => {
    const env = makeEnv();
    const detail = env.services.content.getTask('rue-p2-001');
    expect(detail.origin).toBe('content');
    expect(detail.generated).toBeNull();
    expect(detail.task.id).toBe('rue-p2-001');
  });
});

describe('aiStudy service', () => {
  const methods = ['explain', 'generate', 'listGenerated', 'updateGenerated', 'removeGenerated', 'saveTranscript', 'requestSpeakingFeedback', 'listSpeakingFeedback'];
  // Methods whose work unit has not landed yet still answer that the feature is on its way.
  const stubs = [
    ['generate', [{ type: 'rue.p2' }]],
    ['listGenerated', [{}]],
    ['updateGenerated', ['rue-p2-ai-0001', { status: 'flagged' }]],
    ['removeGenerated', ['rue-p2-ai-0001']],
    ['saveTranscript', [1, { text: 'hello' }]],
    ['requestSpeakingFeedback', [{ taskId: 'speaking-p1-001' }]],
    ['listSpeakingFeedback', [{ taskId: 'speaking-p1-001' }]],
  ];

  it('is registered with the services', () => {
    const env = makeEnv();
    expect(Object.keys(env.services.aiStudy).sort()).toEqual([...methods].sort());
  });

  it.each(stubs)('%s answers that the feature is on its way', async (name, args) => {
    const env = makeEnv();
    const error = await errorOf(() => env.services.aiStudy[name](...args));
    expect(error).toMatchObject({ name: 'DomainError', code: 'NOT_FOUND', message: 'Esta función está en camino.' });
  });
});
