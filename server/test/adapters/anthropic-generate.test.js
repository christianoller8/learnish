// generateTask of the Anthropic adapter: exact request of R18, server-side fallback and mapping of outcomes.
import { describe, expect, it } from 'vitest';
import { createAnthropicClient } from '../../src/adapters/anthropic/index.js';
import { sampleDraft } from '../../src/adapters/anthropic/fake-drafts.js';
import { GENERATE_SYSTEM_PROMPT, buildGenerateMessage } from '../../src/adapters/anthropic/generate-prompt.js';
import { toGenerationSchema } from '../../src/content-schema/generation.js';
import { AI_MODELS, AI_TIMEOUTS_MS } from '../../src/config.js';
import { AiError, KEY, createFakeSdk, sdkError, textMessage } from './anthropic-fake-sdk.js';

const INPUT = { type: 'rue.p2', difficulty: 2, topic: null, avoidTitles: ['A week in the kitchen'], repair: null };
const DRAFT = sampleDraft('rue.p2');

function setup() {
  const fake = createFakeSdk();
  const client = createAnthropicClient({ createSdkClient: fake.createSdkClient, AiError });
  return { fake, client };
}

describe('generateTask: request', () => {
  it('sends the exact request of R18 through the beta endpoint with the server-side fallback', async () => {
    const { fake, client } = setup();
    fake.queue(textMessage(DRAFT), { beta: true });
    await client.generateTask(INPUT, KEY);

    expect(fake.calls.plain).toHaveLength(0);
    expect(fake.calls.beta).toHaveLength(1);
    expect(fake.calls.beta[0]).toEqual({
      model: 'claude-opus-5-5',
      max_tokens: 32000,
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
      system: [{ type: 'text', text: GENERATE_SYSTEM_PROMPT, cache_control: { type: 'ephemeral' } }],
      messages: [{ role: 'user', content: buildGenerateMessage(INPUT) }],
      output_config: { effort: 'high', format: { type: 'json_schema', schema: toGenerationSchema('rue.p2') } },
    });
  });

  it('derives the schema from the type it is asked for', async () => {
    const { fake, client } = setup();
    fake.queue(textMessage(sampleDraft('rue.p4')), { beta: true });
    await client.generateTask({ ...INPUT, type: 'rue.p4' }, KEY);
    expect(fake.calls.beta[0].output_config.format.schema).toEqual(toGenerationSchema('rue.p4'));
  });

  it('sends no sampling parameters, no thinking and no prefill', async () => {
    const { fake, client } = setup();
    fake.queue(textMessage(DRAFT), { beta: true });
    await client.generateTask(INPUT, KEY);
    for (const name of ['temperature', 'top_p', 'top_k', 'thinking']) expect(fake.calls.beta[0], name).not.toHaveProperty(name);
    expect(fake.calls.beta[0].messages).toHaveLength(1);
  });

  it('builds the SDK with the generation timeout of 240 s and no SDK retries (the pending window must cover the worst case)', async () => {
    const { fake, client } = setup();
    fake.queue(textMessage(DRAFT), { beta: true });
    await client.generateTask(INPUT, KEY);
    expect(fake.calls.clients).toEqual([{ apiKey: KEY, timeoutMs: 240_000, maxRetries: 0 }]);
    expect(AI_TIMEOUTS_MS.generate).toBe(240_000);
  });

  it('takes the model from the configuration', async () => {
    const fake = createFakeSdk();
    const client = createAnthropicClient({ models: { ...AI_MODELS, generate: 'claude-test-gen' }, createSdkClient: fake.createSdkClient, AiError });
    fake.queue(textMessage(DRAFT), { beta: true });
    await client.generateTask(INPUT, KEY);
    expect(fake.calls.beta[0].model).toBe('claude-test-gen');
  });

  it('puts the previous draft and the problems in the message of a repair call', async () => {
    const { fake, client } = setup();
    fake.queue(textMessage(DRAFT), { beta: true });
    const repair = { previous: { title: 'Old' }, issues: ['/questions/0/answers: duplicate'] };
    await client.generateTask({ ...INPUT, repair }, KEY);
    expect(fake.calls.beta[0].messages[0].content).toContain('"title": "Old"');
    expect(fake.calls.beta[0].messages[0].content).toContain('/questions/0/answers: duplicate');
  });

  it('refuses a type it cannot generate before reaching the network', async () => {
    const { fake, client } = setup();
    await expect(client.generateTask({ ...INPUT, type: 'rue.p6' }, KEY)).rejects.toThrow(/rue\.p6/);
    expect(fake.createSdkClient).not.toHaveBeenCalled();
  });
});

describe('generateTask: fallback beta', () => {
  it('tries again without the beta when the account answers 400', async () => {
    const { fake, client } = setup();
    fake.queue(sdkError(400, 'unknown beta'), { beta: true });
    fake.queue(textMessage(DRAFT), { beta: true });
    const result = await client.generateTask(INPUT, KEY);
    expect(result.draft).toEqual(DRAFT);
    expect(fake.calls.beta).toHaveLength(2);
    expect(fake.calls.beta[1]).not.toHaveProperty('betas');
    expect(fake.calls.beta[1]).not.toHaveProperty('fallbacks');
    expect(fake.calls.beta[1].model).toBe('claude-opus-5-5');
  });

  it('does not try again when the 400 is about the balance', async () => {
    const { fake, client } = setup();
    fake.queue(sdkError(400, 'Your credit balance is too low'), { beta: true });
    await expect(client.generateTask(INPUT, KEY)).rejects.toMatchObject({ code: 'AI_BILLING' });
    expect(fake.calls.beta).toHaveLength(1);
  });

  it('does not try again for other errors', async () => {
    const { fake, client } = setup();
    fake.queue(sdkError(429), { beta: true });
    await expect(client.generateTask(INPUT, KEY)).rejects.toMatchObject({ code: 'AI_RATE_LIMITED' });
    expect(fake.calls.beta).toHaveLength(1);
  });

  it('reports the error of the second attempt when both fail', async () => {
    const { fake, client } = setup();
    fake.queue(sdkError(400, 'unknown beta'), { beta: true });
    fake.queue(sdkError(401), { beta: true });
    await expect(client.generateTask(INPUT, KEY)).rejects.toMatchObject({ code: 'AI_KEY_INVALID' });
  });
});

describe('generateTask: result and errors', () => {
  it('returns the draft, the model that answered and the usage with the cache tokens', async () => {
    const { fake, client } = setup();
    fake.queue(textMessage(DRAFT, { model: 'claude-opus-5-5', usage: { input_tokens: 3000, output_tokens: 9000, cache_read_input_tokens: 700, cache_creation_input_tokens: 0 } }), { beta: true });
    expect(await client.generateTask(INPUT, KEY)).toEqual({
      draft: DRAFT,
      model: 'claude-opus-5-5',
      usage: { inputTokens: 3000, outputTokens: 9000, cacheReadTokens: 700, cacheWriteTokens: 0 },
    });
  });

  it.each([
    ['a refusal', textMessage('', { stop_reason: 'refusal', content: [] }), 'AI_REFUSED'],
    ['a truncated answer', textMessage('{"title":', { stop_reason: 'max_tokens' }), 'AI_BAD_RESPONSE'],
    ['broken JSON', textMessage('{ nope'), 'AI_BAD_RESPONSE'],
    ['no text block', textMessage('x', { content: [] }), 'AI_BAD_RESPONSE'],
    ['a JSON array', textMessage('[1, 2]'), 'AI_BAD_RESPONSE'],
    ['a JSON string', textMessage('"hello"'), 'AI_BAD_RESPONSE'],
    ['null', textMessage('null'), 'AI_BAD_RESPONSE'],
  ])('maps %s to %s', async (_label, message, code) => {
    const { fake, client } = setup();
    fake.queue(message, { beta: true });
    await expect(client.generateTask(INPUT, KEY)).rejects.toMatchObject({ name: 'AiError', code });
  });

  it('leaves the content validator, not the adapter, to judge the draft: a well-formed object always comes back', async () => {
    const { fake, client } = setup();
    fake.queue(textMessage({ title: 'x' }), { beta: true });
    expect((await client.generateTask(INPUT, KEY)).draft).toEqual({ title: 'x' });
  });
});

describe('generateTask: what a failed call still reports', () => {
  it('attaches the usage to a refusal, a truncation and an unusable answer', async () => {
    for (const over of [{ stop_reason: 'refusal' }, { stop_reason: 'max_tokens' }]) {
      const { fake, client } = setup();
      fake.queue(textMessage(DRAFT, over), { beta: true });
      const error = await client.generateTask(INPUT, KEY).catch((e) => e);
      expect(error).toBeInstanceOf(AiError);
      expect(error.usage).toEqual({ inputTokens: 1200, outputTokens: 400, cacheReadTokens: 0, cacheWriteTokens: 0 });
    }
    const { fake, client } = setup();
    fake.queue(textMessage('not json'), { beta: true });
    expect((await client.generateTask(INPUT, KEY).catch((e) => e)).usage).toMatchObject({ outputTokens: 400 });
  });

  it('flags a request timeout so the service can bill it', async () => {
    const { fake, client } = setup();
    fake.queue(Object.assign(new Error('Request timed out.'), { name: 'APIConnectionTimeoutError' }), { beta: true });
    const error = await client.generateTask(INPUT, KEY).catch((e) => e);
    expect(error).toMatchObject({ code: 'AI_OFFLINE', timedOut: true });
  });

  it('does not flag an ordinary connection failure', async () => {
    const { fake, client } = setup();
    fake.queue(Object.assign(new Error('Connection error.'), { name: 'APIConnectionError' }), { beta: true });
    expect((await client.generateTask(INPUT, KEY).catch((e) => e)).timedOut).toBeUndefined();
  });
});
