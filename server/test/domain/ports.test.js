import { describe, expect, it } from 'vitest';
import { ASYNC_PORT_KEYS, PORT_METHODS, SYNC_ADAPTER_KEYS } from '../../src/ports/index.js';
import * as types from '../../src/types.js';

describe('ports', () => {
  it('lists the methods of every adapter key of ARCHITECTURE §3.2', () => {
    for (const key of [...SYNC_ADAPTER_KEYS, ...ASYNC_PORT_KEYS]) {
      expect(PORT_METHODS[key], key).toBeInstanceOf(Array);
      expect(new Set(PORT_METHODS[key]).size).toBe(PORT_METHODS[key].length);
    }
  });

  it('has the shape agreed with the DB agent', () => {
    expect(PORT_METHODS.attempts).toContain('hasAnyAttempt');
    expect(PORT_METHODS.attempts).toHaveLength(24);
    expect(PORT_METHODS.profile).toEqual(['get', 'update']);
    expect(PORT_METHODS.uow).toEqual(['transaction']);
    expect(PORT_METHODS.ai).toEqual(['reviewWriting', 'explainMistake', 'generateTask', 'reviewSpeaking', 'testKey']);
  });

  it('lists the v2.1 ports and the methods they add to the existing ones', () => {
    expect(PORT_METHODS.streakFreezes).toEqual(['listEarnedDays', 'listUsedDays', 'balance', 'earn', 'use']);
    expect(PORT_METHODS.challenges).toEqual(['getWeek', 'createWeek', 'complete', 'listWeeks', 'weekActivity']);
    expect(PORT_METHODS.aiUsage).toHaveLength(8);
    expect(PORT_METHODS.generated).toContain('nextSequence');
    for (const key of ['streakFreezes', 'challenges', 'aiUsage', 'generated']) expect(SYNC_ADAPTER_KEYS).toContain(key);
    expect(PORT_METHODS.secrets).toContain('ensureEncrypted');
    expect(PORT_METHODS.content).toContain('listSearchTerms');
    expect(PORT_METHODS.attempts).toEqual(expect.arrayContaining(['listFirstAttempts', 'firstAttemptsByWeek']));
    expect(PORT_METHODS.speaking).toEqual(expect.arrayContaining(['saveTranscript', 'insertAiFeedback', 'listAiFeedback']));
  });

  it('types.js has no runtime exports', () => {
    expect(Object.keys(types)).toEqual([]);
  });
});
