// reviewSpeaking of the Anthropic adapter: exact request of R19 and mapping of outcomes.
import { describe, expect, it } from 'vitest';
import { createAnthropicClient } from '../../src/adapters/anthropic/index.js';
import { SAMPLE_SPEAKING_FEEDBACK } from '../../src/adapters/anthropic/fake.js';
import { SPEAKING_FEEDBACK_SCHEMA } from '../../src/adapters/anthropic/schema.js';
import { SPEAKING_SYSTEM_PROMPT, buildSpeakingMessage } from '../../src/adapters/anthropic/speaking-prompt.js';
import { AI_MODELS, AI_TIMEOUTS_MS } from '../../src/config.js';
import { AiError, KEY, createFakeSdk, sdkError, textMessage } from './anthropic-fake-sdk.js';

const INPUT = {
  taskType: 'speaking.p1',
  part: 1,
  task: { title: 'Free time', questions: ['What do you do at weekends?'] },
  takes: [{ recordingId: 3, promptIndex: 0, promptText: 'What do you do at weekends?', transcript: 'I usually meet my friends and play football.', wordCount: 8, durationMs: 20_000, wordsPerMinute: 24, engine: 'web-speech', edited: false }],
};

function setup() {
  const fake = createFakeSdk();
  const client = createAnthropicClient({ createSdkClient: fake.createSdkClient, AiError });
  return { fake, client };
}

describe('reviewSpeaking: request', () => {
  it('sends the exact request of R19 through the beta endpoint with the server-side fallback', async () => {
    const { fake, client } = setup();
    fake.queue(textMessage(SAMPLE_SPEAKING_FEEDBACK), { beta: true });
    await client.reviewSpeaking(INPUT, KEY);

    expect(fake.calls.plain).toHaveLength(0);
    expect(fake.calls.beta).toEqual([
      {
        model: 'claude-opus-5-5',
        max_tokens: 16000,
        betas: ['server-side-fallback-2026-07-01'],
        fallbacks: 'default',
        system: [{ type: 'text', text: SPEAKING_SYSTEM_PROMPT, cache_control: { type: 'ephemeral' } }],
        messages: [{ role: 'user', content: buildSpeakingMessage(INPUT) }],
        output_config: { effort: 'high', format: { type: 'json_schema', schema: SPEAKING_FEEDBACK_SCHEMA } },
      },
    ]);
  });

  it('sends no sampling parameters and no thinking', async () => {
    const { fake, client } = setup();
    fake.queue(textMessage(SAMPLE_SPEAKING_FEEDBACK), { beta: true });
    await client.reviewSpeaking(INPUT, KEY);
    for (const name of ['temperature', 'top_p', 'top_k', 'thinking']) expect(fake.calls.beta[0], name).not.toHaveProperty(name);
  });

  it('builds the SDK with the Speaking timeout of 120 s', async () => {
    const { fake, client } = setup();
    fake.queue(textMessage(SAMPLE_SPEAKING_FEEDBACK), { beta: true });
    await client.reviewSpeaking(INPUT, KEY);
    expect(fake.calls.clients).toEqual([{ apiKey: KEY, timeoutMs: 120_000, maxRetries: 1 }]);
    expect(AI_TIMEOUTS_MS.speaking).toBe(120_000);
  });

  it('takes the model from the configuration', async () => {
    const fake = createFakeSdk();
    const client = createAnthropicClient({ models: { ...AI_MODELS, speaking: 'claude-test-speak' }, createSdkClient: fake.createSdkClient, AiError });
    fake.queue(textMessage(SAMPLE_SPEAKING_FEEDBACK), { beta: true });
    await client.reviewSpeaking(INPUT, KEY);
    expect(fake.calls.beta[0].model).toBe('claude-test-speak');
  });
});

describe('reviewSpeaking: fallback beta', () => {
  it('tries again without the beta when the account answers 400, but not for a balance error', async () => {
    const { fake, client } = setup();
    fake.queue(sdkError(400, 'unknown beta'), { beta: true });
    fake.queue(textMessage(SAMPLE_SPEAKING_FEEDBACK), { beta: true });
    await client.reviewSpeaking(INPUT, KEY);
    expect(fake.calls.beta[1]).not.toHaveProperty('betas');
    expect(fake.calls.beta[1]).not.toHaveProperty('fallbacks');

    const second = setup();
    second.fake.queue(sdkError(400, 'Your credit balance is too low'), { beta: true });
    await expect(second.client.reviewSpeaking(INPUT, KEY)).rejects.toMatchObject({ code: 'AI_BILLING' });
    expect(second.fake.calls.beta).toHaveLength(1);
  });
});

describe('reviewSpeaking: result and errors', () => {
  it('returns the feedback, the model and the usage with the cache tokens', async () => {
    const { fake, client } = setup();
    fake.queue(textMessage(SAMPLE_SPEAKING_FEEDBACK, { model: 'claude-opus-5-5', usage: { input_tokens: 2000, output_tokens: 3500, cache_read_input_tokens: 900, cache_creation_input_tokens: 10 } }), { beta: true });
    expect(await client.reviewSpeaking(INPUT, KEY)).toEqual({
      feedback: SAMPLE_SPEAKING_FEEDBACK,
      model: 'claude-opus-5-5',
      usage: { inputTokens: 2000, outputTokens: 3500, cacheReadTokens: 900, cacheWriteTokens: 10 },
    });
  });

  it.each([
    ['a refusal', textMessage('', { stop_reason: 'refusal', content: [] }), 'AI_REFUSED'],
    ['a truncated answer', textMessage('{"scores":', { stop_reason: 'max_tokens' }), 'AI_BAD_RESPONSE'],
    ['broken JSON', textMessage('nope'), 'AI_BAD_RESPONSE'],
    ['an empty object', textMessage({}), 'AI_BAD_RESPONSE'],
    ['a score of 6', textMessage({ ...SAMPLE_SPEAKING_FEEDBACK, scores: { ...SAMPLE_SPEAKING_FEEDBACK.scores, globalAchievement: { score: 6, justificationEs: 'x' } } }), 'AI_BAD_RESPONSE'],
    ['a pronunciation score', textMessage({ ...SAMPLE_SPEAKING_FEEDBACK, scores: { ...SAMPLE_SPEAKING_FEEDBACK.scores, pronunciation: { score: 3, justificationEs: 'x' } } }), 'AI_BAD_RESPONSE'],
    ['an unknown correction category', textMessage({ ...SAMPLE_SPEAKING_FEEDBACK, corrections: [{ original: 'a', corrected: 'b', explanationEs: 'c', category: 'spelling' }] }), 'AI_BAD_RESPONSE'],
  ])('maps %s to %s', async (_label, message, code) => {
    const { fake, client } = setup();
    fake.queue(message, { beta: true });
    await expect(client.reviewSpeaking(INPUT, KEY)).rejects.toMatchObject({ name: 'AiError', code });
  });

  it.each([
    [401, 'AI_KEY_INVALID'],
    [402, 'AI_BILLING'],
    [429, 'AI_RATE_LIMITED'],
    [500, 'AI_UNAVAILABLE'],
  ])('maps HTTP %i to %s', async (status, code) => {
    const { fake, client } = setup();
    fake.queue(sdkError(status), { beta: true });
    await expect(client.reviewSpeaking(INPUT, KEY)).rejects.toMatchObject({ code });
  });
});
