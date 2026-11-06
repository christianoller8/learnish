import { describe, expect, it } from 'vitest';
import { AI_EFFORT, AI_LIMITS, AI_MODEL, AI_MODELS, AI_PRICES_USD_PER_MTOK, AI_TIMEOUTS_MS, APP_VERSION, loadConfig } from '../../src/config.js';

describe('AI configuration (MEJORAS §2.7)', () => {
  it('assigns a model to every feature and keeps AI_MODEL as the Writing alias', () => {
    expect(AI_MODELS).toEqual({ writing: 'claude-opus-5-5', explain: 'claude-haiku-5-5', generate: 'claude-opus-5-5', speaking: 'claude-opus-5-5' });
    expect(AI_MODEL).toBe(AI_MODELS.writing);
  });

  it('sets the daily limits, efforts and timeouts', () => {
    expect(AI_LIMITS).toEqual({ writing: 20, explain: 30, generate: 5, speaking: 10 });
    expect(AI_EFFORT).toEqual({ explain: 'medium', generate: 'high', speaking: 'high' });
    expect(AI_TIMEOUTS_MS).toEqual({ writing: 120_000, explain: 30_000, generate: 240_000, speaking: 120_000 });
  });

  it('prices every model in use, cache included', () => {
    for (const model of new Set(Object.values(AI_MODELS))) {
      expect(AI_PRICES_USD_PER_MTOK[model], model).toEqual({ input: expect.any(Number), output: expect.any(Number), cacheRead: expect.any(Number), cacheWrite: expect.any(Number) });
    }
    expect(AI_PRICES_USD_PER_MTOK['claude-opus-5-5']).toEqual({ input: 4, output: 20, cacheRead: 0.2, cacheWrite: 5 });
    expect(AI_PRICES_USD_PER_MTOK['claude-haiku-5-5']).toEqual({ input: 0.1, output: 0.5, cacheRead: 0.01, cacheWrite: 0.125 });
    expect(AI_PRICES_USD_PER_MTOK['claude-sonnet-5-5']).toEqual({ input: 2, output: 10, cacheRead: 0.2, cacheWrite: 2.5 });
  });

  it('cannot be changed at run time', () => {
    expect(Object.isFrozen(AI_MODELS)).toBe(true);
    expect(Object.isFrozen(AI_LIMITS)).toBe(true);
  });
});

describe('loadConfig', () => {
  it('reports the v2.1 version', () => {
    expect(APP_VERSION).toBe('2.1.0');
    expect(loadConfig({ port: 0 }, {}).version).toBe('2.1.0');
  });

  it('turns the simulated AI on only with LEARNISH_AI_FAKE=1', () => {
    expect(loadConfig({ port: 0 }, {}).aiFake).toBe(false);
    expect(loadConfig({ port: 0 }, { LEARNISH_AI_FAKE: '1' }).aiFake).toBe(true);
    expect(loadConfig({ port: 0 }, { LEARNISH_AI_FAKE: 'true' }).aiFake).toBe(false);
    expect(loadConfig({ port: 0, aiFake: true }, {}).aiFake).toBe(true);
  });

  it('lets LEARNISH_SECRET_CIPHER choose the cipher of the key and defaults to auto', () => {
    expect(loadConfig({ port: 0 }, {}).secretCipher).toBe('auto');
    expect(loadConfig({ port: 0 }, { LEARNISH_SECRET_CIPHER: 'aes-gcm' }).secretCipher).toBe('aes-gcm');
    expect(loadConfig({ port: 0 }, { LEARNISH_SECRET_CIPHER: 'dpapi' }).secretCipher).toBe('dpapi');
  });
});
