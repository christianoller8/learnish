// What CONTRACTS leaves in place for SRV-CORE and SRV-AI (MEJORAS §2.7): neutral values and stub services.
import { describe, expect, it } from 'vitest';
import { makeEnv } from './helpers.js';

describe('neutral values of the v2.1 responses', () => {
  it('gamification overview starts with no protectors and no frozen days', () => {
    const env = makeEnv();
    const overview = env.services.gamification.overview();
    expect(overview.streak.freezes).toEqual({ available: 0, max: 2, nextAtStreak: 7, frozenDays: [], lastUsedDay: null });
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
  it('is registered with the services', () => {
    const env = makeEnv();
    expect(Object.keys(env.services.aiStudy).sort()).toEqual(['explain', 'generate', 'listGenerated', 'listSpeakingFeedback', 'removeGenerated', 'requestSpeakingFeedback', 'saveTranscript', 'updateGenerated']);
  });
});
