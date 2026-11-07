// explainMistake of the Anthropic adapter: exact shape of the request and mapping of every outcome (MEJORAS R10).
import { describe, expect, it } from 'vitest';
import { createAnthropicClient } from '../../src/adapters/anthropic/index.js';
import { EXPLAIN_SYSTEM_PROMPT, buildExplainMessage } from '../../src/adapters/anthropic/explain-prompt.js';
import { EXPLAIN_SCHEMA } from '../../src/adapters/anthropic/schema.js';
import { AI_MODELS, AI_TIMEOUTS_MS } from '../../src/config.js';
import { AiError, KEY, createFakeSdk, sdkError, textMessage } from './anthropic-fake-sdk.js';

const INPUT = {
  taskType: 'rue.p2',
  component: 'use-of-english',
  format: 'text',
  instructions: 'Use only one word in each gap.',
  context: { sentence: 'She decided to {{3}} part in the course.' },
  question: { n: 3 },
  responseText: 'make',
  score: 0,
  maxScore: 1,
  reason: null,
  correctAnswers: ['take'],
  explanationEs: "'Take part in' es la expresión fija.",
};
const EXPLANATION = { whyWrongEs: 'No encaja.', whyRightEs: 'Es la expresión fija *take part in*.', tipEs: 'Aprende la expresión entera.' };

function setup() {
  const fake = createFakeSdk();
  const client = createAnthropicClient({ createSdkClient: fake.createSdkClient, AiError });
  return { fake, client };
}

describe('explainMistake: request', () => {
  it('sends the exact request of R10 with the plain (non-beta) endpoint', async () => {
    const { fake, client } = setup();
    fake.queue(textMessage(EXPLANATION));
    await client.explainMistake(INPUT, KEY);

    expect(fake.calls.beta).toHaveLength(0);
    expect(fake.calls.plain).toHaveLength(1);
    expect(fake.calls.plain[0]).toEqual({
      model: 'claude-haiku-5-5',
      max_tokens: 4000,
      system: [{ type: 'text', text: EXPLAIN_SYSTEM_PROMPT, cache_control: { type: 'ephemeral' } }],
      messages: [{ role: 'user', content: buildExplainMessage(INPUT) }],
      output_config: { effort: 'medium', format: { type: 'json_schema', schema: EXPLAIN_SCHEMA } },
    });
  });

  it('sends no betas, fallbacks, thinking, sampling parameters or prefill', async () => {
    const { fake, client } = setup();
    fake.queue(textMessage(EXPLANATION));
    await client.explainMistake(INPUT, KEY);
    const request = fake.calls.plain[0];
    for (const name of ['betas', 'fallbacks', 'thinking', 'temperature', 'top_p', 'top_k']) expect(request, name).not.toHaveProperty(name);
    expect(request.messages).toHaveLength(1);
    expect(request.messages[0].role).toBe('user');
  });

  it('builds the SDK with the key and the explain timeout', async () => {
    const { fake, client } = setup();
    fake.queue(textMessage(EXPLANATION));
    await client.explainMistake(INPUT, KEY);
    expect(fake.calls.clients).toEqual([{ apiKey: KEY, timeoutMs: AI_TIMEOUTS_MS.explain }]);
    expect(AI_TIMEOUTS_MS.explain).toBe(30_000);
  });

  it('takes the model, effort and timeout from the configuration it was given', async () => {
    const fake = createFakeSdk();
    const client = createAnthropicClient({ models: { ...AI_MODELS, explain: 'claude-test-explain' }, timeouts: { ...AI_TIMEOUTS_MS, explain: 777 }, createSdkClient: fake.createSdkClient, AiError });
    fake.queue(textMessage(EXPLANATION));
    await client.explainMistake(INPUT, KEY);
    expect(fake.calls.plain[0].model).toBe('claude-test-explain');
    expect(fake.calls.clients[0].timeoutMs).toBe(777);
  });
});

describe('explainMistake: result', () => {
  it('returns the explanation, the model that answered and the usage with the cache tokens', async () => {
    const { fake, client } = setup();
    fake.queue(textMessage(EXPLANATION, { model: 'claude-haiku-5-5', usage: { input_tokens: 150, output_tokens: 600, cache_read_input_tokens: 1000, cache_creation_input_tokens: 40 } }));
    expect(await client.explainMistake(INPUT, KEY)).toEqual({
      explanation: EXPLANATION,
      model: 'claude-haiku-5-5',
      usage: { inputTokens: 150, outputTokens: 600, cacheReadTokens: 1000, cacheWriteTokens: 40 },
    });
  });

  it('counts missing or null token fields as zero', async () => {
    const { fake, client } = setup();
    fake.queue(textMessage(EXPLANATION, { usage: { input_tokens: 10, output_tokens: 20, cache_read_input_tokens: null, cache_creation_input_tokens: null } }));
    expect((await client.explainMistake(INPUT, KEY)).usage).toEqual({ inputTokens: 10, outputTokens: 20, cacheReadTokens: 0, cacheWriteTokens: 0 });
    fake.queue(textMessage(EXPLANATION, { usage: undefined }));
    expect((await client.explainMistake(INPUT, KEY)).usage).toEqual({ inputTokens: 0, outputTokens: 0, cacheReadTokens: 0, cacheWriteTokens: 0 });
  });

  it('falls back to the configured model when the response does not name one', async () => {
    const { fake, client } = setup();
    fake.queue(textMessage(EXPLANATION, { model: undefined }));
    expect((await client.explainMistake(INPUT, KEY)).model).toBe(AI_MODELS.explain);
  });
});

describe('explainMistake: bad answers', () => {
  const rejected = async (outcome) => {
    const { fake, client } = setup();
    fake.queue(outcome);
    return client.explainMistake(INPUT, KEY).catch((error) => error);
  };

  it('maps a refusal to AI_REFUSED', async () => {
    expect(await rejected(textMessage('', { stop_reason: 'refusal', content: [] }))).toMatchObject({ name: 'AiError', code: 'AI_REFUSED' });
  });

  it('maps a truncated answer to AI_BAD_RESPONSE', async () => {
    expect(await rejected(textMessage('{"whyWr', { stop_reason: 'max_tokens' }))).toMatchObject({ code: 'AI_BAD_RESPONSE' });
  });

  it('maps broken JSON, a missing text block and a schema mismatch to AI_BAD_RESPONSE', async () => {
    expect(await rejected(textMessage('not json at all'))).toMatchObject({ code: 'AI_BAD_RESPONSE' });
    expect(await rejected(textMessage('x', { content: [{ type: 'thinking', thinking: '' }] }))).toMatchObject({ code: 'AI_BAD_RESPONSE' });
    expect(await rejected(textMessage({ whyWrongEs: 'a', whyRightEs: 'b' }))).toMatchObject({ code: 'AI_BAD_RESPONSE' });
    expect(await rejected(textMessage({ ...EXPLANATION, extra: 'x' }))).toMatchObject({ code: 'AI_BAD_RESPONSE' });
    expect(await rejected(textMessage({ ...EXPLANATION, tipEs: 3 }))).toMatchObject({ code: 'AI_BAD_RESPONSE' });
  });
});

describe('explainMistake: SDK errors', () => {
  it.each([
    [401, 'AI_KEY_INVALID'],
    [403, 'AI_KEY_INVALID'],
    [402, 'AI_BILLING'],
    [404, 'AI_UNAVAILABLE'],
    [429, 'AI_RATE_LIMITED'],
    [500, 'AI_UNAVAILABLE'],
    [529, 'AI_UNAVAILABLE'],
  ])('maps HTTP %i to %s', async (status, code) => {
    const { fake, client } = setup();
    fake.queue(sdkError(status));
    await expect(client.explainMistake(INPUT, KEY)).rejects.toMatchObject({ name: 'AiError', code });
  });

  it('keeps retry-after of a 429', async () => {
    const { fake, client } = setup();
    fake.queue(sdkError(429, 'slow down', { 'retry-after': '12' }));
    await expect(client.explainMistake(INPUT, KEY)).rejects.toMatchObject({ code: 'AI_RATE_LIMITED', retryAfterSeconds: 12 });
  });

  it('maps a connection failure to AI_OFFLINE', async () => {
    const { fake, client } = setup();
    fake.queue(Object.assign(new Error('Connection error.'), { name: 'APIConnectionError' }));
    await expect(client.explainMistake(INPUT, KEY)).rejects.toMatchObject({ code: 'AI_OFFLINE' });
  });

  it('does not try again without a fallback beta: there is none for this model', async () => {
    const { fake, client } = setup();
    fake.queue(sdkError(400, 'invalid request'));
    await expect(client.explainMistake(INPUT, KEY)).rejects.toMatchObject({ code: 'AI_BAD_RESPONSE' });
    expect(fake.calls.plain).toHaveLength(1);
    expect(fake.calls.beta).toHaveLength(0);
  });

  it('never puts the key in an error message', async () => {
    const { fake, client } = setup();
    fake.queue(sdkError(401, `invalid x-api-key ${KEY}`));
    const error = await client.explainMistake(INPUT, KEY).catch((e) => e);
    expect(error.message).not.toContain(KEY);
  });
});
