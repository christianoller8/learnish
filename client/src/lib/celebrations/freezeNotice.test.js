import { describe, expect, it } from 'vitest';
import { FREEZE_SEEN_KEY, shouldAnnounceFreeze } from './freezeNotice.js';

describe('shouldAnnounceFreeze (R11)', () => {
  it('announces a protector spent yesterday that was not announced yet', () => {
    expect(shouldAnnounceFreeze({ lastUsedDay: '2026-11-05', seenDay: null, today: '2026-11-06' })).toBe(true);
    expect(shouldAnnounceFreeze({ lastUsedDay: '2026-11-05', seenDay: '2026-10-20', today: '2026-11-06' })).toBe(true);
  });

  it('announces each spent day once', () => {
    expect(shouldAnnounceFreeze({ lastUsedDay: '2026-11-05', seenDay: '2026-11-05', today: '2026-11-06' })).toBe(false);
  });

  it('stays silent when no protector was ever spent', () => {
    expect(shouldAnnounceFreeze({ lastUsedDay: null, seenDay: null, today: '2026-11-06' })).toBe(false);
    expect(shouldAnnounceFreeze({ lastUsedDay: undefined, seenDay: null, today: '2026-11-06' })).toBe(false);
  });

  it('does not announce an old protector the user has long forgotten', () => {
    expect(shouldAnnounceFreeze({ lastUsedDay: '2026-09-01', seenDay: null, today: '2026-11-06' })).toBe(false);
  });

  it('exports the storage key', () => {
    expect(FREEZE_SEEN_KEY).toBe('learnish.freeze.seenDay');
  });
});
