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
    expect(PORT_METHODS.attempts).toHaveLength(22);
    expect(PORT_METHODS.profile).toEqual(['get', 'update']);
    expect(PORT_METHODS.uow).toEqual(['transaction']);
    expect(PORT_METHODS.ai).toEqual(['reviewWriting', 'testKey']);
  });

  it('types.js has no runtime exports', () => {
    expect(Object.keys(types)).toEqual([]);
  });
});
