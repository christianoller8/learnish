// Client signature and stubs of the v2.1 AI features, plus the simulated client (MEJORAS §2.7).
import Ajv from 'ajv';
import { describe, expect, it, vi } from 'vitest';
import { AI_MODELS, AI_TIMEOUTS_MS } from '../../src/config.js';
import { createAnthropicClient } from '../../src/adapters/anthropic/index.js';
import { createFakeAnthropicClient, SAMPLE_FEEDBACK } from '../../src/adapters/anthropic/fake.js';
import { EXPLAIN_SCHEMA, FEEDBACK_SCHEMA } from '../../src/adapters/anthropic/schema.js';
import { AiError } from '../../src/adapters/errors.js';
import { GENERATION_TYPES, toGenerationSchema } from '../../src/content-schema/generation.js';
import { KEY, createFakeSdk, sdkError } from './anthropic-fake-sdk.js';


describe('createAnthropicClient: v2.1 signature', () => {
  it('exposes every method of the AI port', () => {
    const client = createAnthropicClient({ createSdkClient: vi.fn() });
    expect(Object.keys(client).sort()).toEqual(['explainMistake', 'generateTask', 'reviewSpeaking', 'reviewWriting', 'testKey']);
  });

  it('works with the default models and timeouts', () => {
    expect(() => createAnthropicClient()).not.toThrow();
  });

  it('asks Writing for the Writing model with the Writing timeout', async () => {
    const stream = vi.fn(() => ({ finalMessage: async () => ({ stop_reason: 'refusal', content: [], usage: {} }) }));
    const createSdkClient = vi.fn(() => ({ beta: { messages: { stream } }, models: { retrieve: vi.fn() } }));
    const client = createAnthropicClient({
      models: { ...AI_MODELS, writing: 'claude-test-writing' },
      timeouts: { ...AI_TIMEOUTS_MS, writing: 4321 },
      createSdkClient,
      AiError,
    });
    await expect(client.reviewWriting({ part: 1, genre: 'essay', text: 'x', wordCount: 1, notes: [], wordRange: [1, 2], selfScores: null }, KEY)).rejects.toMatchObject({ code: 'AI_REFUSED' });
    expect(createSdkClient).toHaveBeenCalledWith({ apiKey: KEY, timeoutMs: 4321 });
    expect(stream.mock.calls[0][0].model).toBe('claude-test-writing');
  });

  it('tests the key against the Writing model first', async () => {
    const retrieve = vi.fn(async () => ({}));
    const client = createAnthropicClient({ createSdkClient: () => ({ models: { retrieve } }) });
    expect(await client.testKey(KEY)).toEqual({ ok: true, unavailableModels: [] });
    expect(retrieve).toHaveBeenCalledWith(AI_MODELS.writing);
  });

  it.each([
    ['reviewSpeaking', { part: 1 }],
  ])('%s is a stub that answers AI_UNAVAILABLE without calling Claude', async (method, input) => {
    const createSdkClient = vi.fn();
    const client = createAnthropicClient({ createSdkClient, AiError });
    await expect(client[method](input, KEY)).rejects.toMatchObject({ name: 'AiError', code: 'AI_UNAVAILABLE' });
    expect(createSdkClient).not.toHaveBeenCalled();
  });

  it('throws the error class it was given', async () => {
    class Mine extends Error {
      constructor(code, options) {
        super(options?.message ?? code);
        this.code = code;
      }
    }
    const fake = createFakeSdk();
    fake.queue(sdkError(401));
    const client = createAnthropicClient({ AiError: Mine, createSdkClient: fake.createSdkClient });
    await expect(client.explainMistake({ taskType: 'rue.p2', context: {}, question: { n: 1 }, responseText: '', correctAnswers: [], explanationEs: 'x', instructions: '' }, KEY)).rejects.toBeInstanceOf(Mine);
  });
});

describe('createFakeAnthropicClient (LEARNISH_AI_FAKE=1)', () => {
  it('exposes the same methods as the real client', () => {
    expect(Object.keys(createFakeAnthropicClient({ AiError })).sort()).toEqual(Object.keys(createAnthropicClient()).sort());
  });

  it('returns a sample Writing feedback that fits the schema, and never needs a key', async () => {
    const client = createFakeAnthropicClient({ AiError });
    const result = await client.reviewWriting({ text: 'anything' }, '');
    expect(result.model).toBe(AI_MODELS.writing);
    expect(result.usage).toEqual({ inputTokens: expect.any(Number), outputTokens: expect.any(Number) });
    expect(result.feedback).toEqual(SAMPLE_FEEDBACK);
    expect(new Ajv({ strict: true }).validate(FEEDBACK_SCHEMA, result.feedback)).toBe(true);
  });

  it('returns a copy, so a caller cannot change the sample', async () => {
    const client = createFakeAnthropicClient({ AiError });
    const first = await client.reviewWriting({}, '');
    first.feedback.overallEs = 'changed';
    expect((await client.reviewWriting({}, '')).feedback.overallEs).toBe(SAMPLE_FEEDBACK.overallEs);
  });

  it('returns a sample explanation that fits the schema', async () => {
    const client = createFakeAnthropicClient({ AiError });
    const result = await client.explainMistake({}, '');
    expect(result.model).toBe(AI_MODELS.explain);
    expect(result.usage).toEqual({ inputTokens: expect.any(Number), outputTokens: expect.any(Number), cacheReadTokens: 0, cacheWriteTokens: 0 });
    expect(new Ajv({ strict: true }).validate(EXPLAIN_SCHEMA, result.explanation)).toBe(true);
  });

  it('returns a valid draft for every type it can generate, and refuses the others', async () => {
    const client = createFakeAnthropicClient({ AiError });
    for (const type of GENERATION_TYPES) {
      const result = await client.generateTask({ type }, '');
      expect(result.model).toBe(AI_MODELS.generate);
      expect(new Ajv({ strict: true }).validate(toGenerationSchema(type), result.draft), type).toBe(true);
    }
    await expect(client.generateTask({ type: 'rue.p6' }, '')).rejects.toMatchObject({ code: 'AI_UNAVAILABLE' });
  });

  it('answers AI_UNAVAILABLE for the features that are not ready', async () => {
    const client = createFakeAnthropicClient({ AiError });
    for (const method of ['reviewSpeaking']) {
      await expect(client[method]({}, KEY), method).rejects.toMatchObject({ name: 'AiError', code: 'AI_UNAVAILABLE' });
    }
  });

  it('accepts any key in testKey', async () => {
    expect(await createFakeAnthropicClient({ AiError }).testKey('nope')).toEqual({ ok: true, unavailableModels: [] });
  });
});
