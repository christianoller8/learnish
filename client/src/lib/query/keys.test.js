import { describe, expect, it } from 'vitest';
import { REWARD_INVALIDATIONS, qk } from './keys.js';

describe('v2.1 query keys', () => {
  it('extends the progress family under the same prefix', () => {
    expect(qk.progress.components(90)).toEqual(['progress', 'components', 90]);
    expect(qk.progress.components()).toEqual(['progress', 'components', null]);
    expect(qk.progress.answers('reading', 30, 40)).toEqual(['progress', 'answers', 'reading', 30, 40]);
    expect(qk.progress.answers()).toEqual(['progress', 'answers', null, null, null]);
    expect(qk.progress.readiness).toEqual(['progress', 'readiness']);
    expect(qk.progress.weekly('2026-11-02')).toEqual(['progress', 'weekly', '2026-11-02']);
    expect(qk.progress.weekly()).toEqual(['progress', 'weekly', null]);
    for (const key of [qk.progress.components(1), qk.progress.readiness, qk.progress.weekly()]) expect(key.slice(0, 1)).toEqual(qk.progress.all);
  });

  it('adds challenges, generated and explanation families', () => {
    expect(qk.challenges.all).toEqual(['challenges']);
    expect(qk.challenges.week).toEqual(['challenges', 'week']);
    expect(qk.challenges.history(8)).toEqual(['challenges', 'history', 8]);
    expect(qk.challenges.history()).toEqual(['challenges', 'history', null]);
    expect(qk.generated.all).toEqual(['generated']);
    expect(qk.generated.list()).toEqual(['generated', 'list', {}]);
    expect(qk.generated.list({ type: 'rue.p1' })).toEqual(['generated', 'list', { type: 'rue.p1' }]);
    expect(qk.explanation(5)).toEqual(['explanation', 5]);
    expect(qk.speaking.feedback('sp-1')).toEqual(['speaking', 'feedback', 'sp-1']);
    expect(qk.speaking.feedback('sp-1').slice(0, 1)).toEqual(qk.speaking.all);
  });

  it('keeps the existing speaking keys', () => {
    expect(qk.speaking.tasks).toEqual(['speaking', 'tasks']);
    expect(qk.speaking.recordings({ taskId: 'a' })).toEqual(['speaking', 'recordings', { taskId: 'a' }]);
  });

  it('invalidates challenges after a reward', () => {
    expect(REWARD_INVALIDATIONS).toContainEqual(qk.challenges.all);
    expect(REWARD_INVALIDATIONS).toHaveLength(6);
  });
});
