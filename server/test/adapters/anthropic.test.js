import { describe, expect, it, vi } from 'vitest';
import { createAnthropicClient } from '../../src/adapters/anthropic/index.js';
import { buildUserMessage, SYSTEM_PROMPT } from '../../src/adapters/anthropic/prompt.js';
import { FEEDBACK_SCHEMA } from '../../src/adapters/anthropic/schema.js';
import { AiError } from '../../src/adapters/errors.js';

const KEY = 'sk-ant-test-0000';

const feedback = () => ({
  scores: {
    content: { score: 4, justificationEs: 'Cubre los puntos.' },
    communicativeAchievement: { score: 4, justificationEs: 'Registro adecuado.' },
    organisation: { score: 3, justificationEs: 'Faltan conectores.' },
    language: { score: 4, justificationEs: 'Buen rango.' },
  },
  overallEs: 'Un buen texto.',
  strengthsEs: ['Ideas claras'],
  improvementsEs: ['Más conectores'],
  corrections: [{ original: 'I am agree', corrected: 'I agree', explanationEs: 'Agree es verbo.', category: 'grammar' }],
  upgrades: [{ original: 'good', suggestion: 'beneficial', whyEs: 'Más preciso.' }],
  taskCompletionEs: 'Trata las dos notas.',
  estimatedLevel: 'B2',
});

const message = (over = {}) => ({
  model: 'claude-opus-5-5',
  stop_reason: 'end_turn',
  content: [{ type: 'thinking', thinking: '' }, { type: 'text', text: JSON.stringify(feedback()) }],
  usage: { input_tokens: 2500, output_tokens: 4000 },
  ...over,
});

const input = () => ({
  part: 1, genre: 'essay', targetReader: 'teacher', register: 'neutral', context: 'In your English class you have been talking about transport.',
  question: 'Should cars be banned from city centres?', notes: ['air quality', 'public transport'], wordRange: [140, 190],
  text: 'Cars are a problem. I am agree.', wordCount: 7, selfScores: { content: 4, communicativeAchievement: 4, organisation: 3, language: 4 },
});

const sdkError = (status, message = 'error', headers = {}) => Object.assign(new Error(message), { status, name: 'APIError', headers });

/** Fake SDK: `stream` behaviours are consumed in order; the last one repeats. */
function fakeSdk(behaviours, { retrieve } = {}) {
  const queue = [...behaviours];
  const stream = vi.fn(() => {
    const next = queue.length > 1 ? queue.shift() : queue[0];
    return { finalMessage: async () => (typeof next === 'function' ? next() : next) };
  });
  const sdk = { beta: { messages: { stream } }, models: { retrieve: retrieve ?? vi.fn(async () => ({ id: 'claude-opus-5-5' })) } };
  const createSdkClient = vi.fn(() => sdk);
  const client = createAnthropicClient({ model: 'claude-opus-5-5', timeoutMs: 120000, createSdkClient });
  return { client, sdk, stream, createSdkClient };
}

const failing = (error) => () => {
  throw error;
};

describe('createAnthropicClient.reviewWriting', () => {
  it('returns validated feedback, the model that answered and the token usage', async () => {
    const { client } = fakeSdk([message()]);
    expect(await client.reviewWriting(input(), KEY)).toEqual({
      feedback: feedback(), model: 'claude-opus-5-5', usage: { inputTokens: 2500, outputTokens: 4000 },
    });
  });

  it('builds the request of ARCHITECTURE §6.11', async () => {
    const { client, stream, createSdkClient } = fakeSdk([message()]);
    await client.reviewWriting(input(), KEY);
    expect(createSdkClient).toHaveBeenCalledWith({ apiKey: KEY, timeoutMs: 120000 });
    expect(stream).toHaveBeenCalledTimes(1);
    const params = stream.mock.calls[0][0];
    expect(params).toMatchObject({
      model: 'claude-opus-5-5',
      max_tokens: 16000,
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
      system: SYSTEM_PROMPT,
      output_config: { effort: 'high', format: { type: 'json_schema', schema: FEEDBACK_SCHEMA } },
    });
    expect(params.messages).toEqual([{ role: 'user', content: buildUserMessage(input()) }]);
    for (const forbidden of ['thinking', 'temperature', 'top_p', 'top_k']) expect(params).not.toHaveProperty(forbidden);
  });

  it('retries once without the fallback beta when the account rejects it (400)', async () => {
    const { client, stream } = fakeSdk([failing(sdkError(400, 'invalid_request_error: unknown beta')), message()]);
    const result = await client.reviewWriting(input(), KEY);
    expect(result.feedback).toEqual(feedback());
    expect(stream).toHaveBeenCalledTimes(2);
    const retry = stream.mock.calls[1][0];
    expect(retry).not.toHaveProperty('betas');
    expect(retry).not.toHaveProperty('fallbacks');
    expect(retry.output_config.format.schema).toEqual(FEEDBACK_SCHEMA);
  });

  it('does not retry more than once', async () => {
    const { client, stream } = fakeSdk([failing(sdkError(400, 'bad'))]);
    await expect(client.reviewWriting(input(), KEY)).rejects.toMatchObject({ name: 'AiError', code: 'AI_BAD_RESPONSE' });
    expect(stream).toHaveBeenCalledTimes(2);
  });

  it('does not retry a 400 caused by an empty balance', async () => {
    const { client, stream } = fakeSdk([failing(sdkError(400, 'Your credit balance is too low'))]);
    await expect(client.reviewWriting(input(), KEY)).rejects.toMatchObject({ code: 'AI_BILLING' });
    expect(stream).toHaveBeenCalledTimes(1);
  });

  it.each([
    [401, 'AI_KEY_INVALID'],
    [403, 'AI_KEY_INVALID'],
    [402, 'AI_BILLING'],
    [404, 'AI_UNAVAILABLE'],
    [429, 'AI_RATE_LIMITED'],
    [500, 'AI_UNAVAILABLE'],
    [529, 'AI_UNAVAILABLE'],
  ])('maps HTTP %i to %s', async (status, code) => {
    const { client, stream } = fakeSdk([failing(sdkError(status))]);
    await expect(client.reviewWriting(input(), KEY)).rejects.toMatchObject({ name: 'AiError', code });
    expect(stream).toHaveBeenCalledTimes(1);
  });

  it('carries retryAfterSeconds on a 429', async () => {
    const headers = new Headers({ 'retry-after': '37' });
    const { client } = fakeSdk([failing(sdkError(429, 'slow down', headers))]);
    await expect(client.reviewWriting(input(), KEY)).rejects.toMatchObject({ code: 'AI_RATE_LIMITED', retryAfterSeconds: 37 });
  });

  it('maps connection failures and timeouts to AI_OFFLINE', async () => {
    const connection = Object.assign(new Error('Connection error.'), { name: 'APIConnectionError' });
    const timeout = Object.assign(new Error('Request timed out.'), { name: 'APIConnectionTimeoutError' });
    for (const error of [connection, timeout]) {
      const { client } = fakeSdk([failing(error)]);
      await expect(client.reviewWriting(input(), KEY)).rejects.toMatchObject({ code: 'AI_OFFLINE' });
    }
  });

  it('maps a refusal to AI_REFUSED', async () => {
    const { client } = fakeSdk([message({ stop_reason: 'refusal', content: [], stop_details: { type: 'refusal', category: 'general_harms' } })]);
    await expect(client.reviewWriting(input(), KEY)).rejects.toMatchObject({ code: 'AI_REFUSED' });
  });

  it('maps a truncated answer (max_tokens) to AI_BAD_RESPONSE', async () => {
    const { client } = fakeSdk([message({ stop_reason: 'max_tokens', content: [{ type: 'text', text: '{"scores":' }] })]);
    await expect(client.reviewWriting(input(), KEY)).rejects.toMatchObject({ code: 'AI_BAD_RESPONSE' });
  });

  it.each([
    ['text that is not JSON', [{ type: 'text', text: 'Sorry, here you go' }]],
    ['no text block', [{ type: 'thinking', thinking: '' }]],
    ['JSON that breaks the schema', [{ type: 'text', text: JSON.stringify({ ...feedback(), estimatedLevel: 'A1' }) }]],
    ['a missing field', [{ type: 'text', text: JSON.stringify({ ...feedback(), upgrades: undefined }) }]],
    ['an extra field', [{ type: 'text', text: JSON.stringify({ ...feedback(), surprise: true }) }]],
    ['a score out of range', [{ type: 'text', text: JSON.stringify({ ...feedback(), scores: { ...feedback().scores, content: { score: 9, justificationEs: 'x' } } }) }]],
  ])('maps %s to AI_BAD_RESPONSE', async (_name, content) => {
    const { client } = fakeSdk([message({ content })]);
    await expect(client.reviewWriting(input(), KEY)).rejects.toMatchObject({ code: 'AI_BAD_RESPONSE' });
  });

  it('reports the model that actually answered when a fallback ran', async () => {
    const { client } = fakeSdk([message({ model: 'claude-opus-4-8' })]);
    expect((await client.reviewWriting(input(), KEY)).model).toBe('claude-opus-4-8');
  });

  it('uses an injected AiError class', async () => {
    class MyAiError extends Error {
      constructor(code, options = {}) {
        super(code);
        this.name = 'MyAiError';
        this.code = code;
        Object.assign(this, options);
      }
    }
    const client = createAnthropicClient({
      model: 'claude-opus-5-5', AiError: MyAiError,
      createSdkClient: () => ({ beta: { messages: { stream: () => ({ finalMessage: async () => { throw sdkError(401); } }) } } }),
    });
    const error = await client.reviewWriting(input(), KEY).catch((e) => e);
    expect(error).toBeInstanceOf(MyAiError);
    expect(error.code).toBe('AI_KEY_INVALID');
  });

  it('never leaks the key into error messages', async () => {
    const { client } = fakeSdk([failing(sdkError(401, `bad key ${KEY}`))]);
    const error = await client.reviewWriting(input(), KEY).catch((e) => e);
    expect(error).toBeInstanceOf(AiError);
    expect(`${error.message} ${JSON.stringify(error)}`).not.toContain(KEY);
  });
});

describe('createAnthropicClient.testKey', () => {
  it('is ok when the model can be retrieved', async () => {
    const { client, sdk, createSdkClient } = fakeSdk([message()]);
    expect(await client.testKey(KEY)).toEqual({ ok: true });
    expect(sdk.models.retrieve).toHaveBeenCalledWith('claude-opus-5-5');
    expect(createSdkClient).toHaveBeenCalledWith({ apiKey: KEY, timeoutMs: 120000 });
  });

  it.each([
    [401, 'AI_KEY_INVALID', 'La clave de API no es válida o no tiene permisos.'],
    [402, 'AI_BILLING', 'Tu cuenta de Anthropic no tiene saldo disponible.'],
    [404, 'AI_UNAVAILABLE', 'El modelo no está disponible para tu cuenta.'],
    [429, 'AI_RATE_LIMITED', 'Demasiadas peticiones; prueba en unos minutos.'],
    [503, 'AI_UNAVAILABLE', 'Claude está saturado ahora mismo; inténtalo más tarde.'],
  ])('returns a failure result for HTTP %i without throwing', async (status, code, text) => {
    const { client } = fakeSdk([message()], { retrieve: vi.fn(async () => { throw sdkError(status); }) });
    expect(await client.testKey(KEY)).toEqual({ ok: false, code, message: text });
  });

  it('reports a network failure as AI_OFFLINE', async () => {
    const error = Object.assign(new Error('Connection error.'), { name: 'APIConnectionError' });
    const { client } = fakeSdk([message()], { retrieve: vi.fn(async () => { throw error; }) });
    expect(await client.testKey(KEY)).toMatchObject({ ok: false, code: 'AI_OFFLINE' });
  });
});

describe('prompt and schema', () => {
  it('formats the user message with the task, the student text and the self assessment', () => {
    const text = buildUserMessage(input());
    expect(text).toContain('<task>');
    expect(text).toContain('Part: 1 · Genre: essay · Target reader: teacher · Register: neutral');
    expect(text).toContain('Question: Should cars be banned from city centres?');
    expect(text).toContain('Notes: 1) air quality 2) public transport 3) (your own idea)');
    expect(text).toContain('Word range: 140–190');
    expect(text).toContain('<student_text word_count="7">\nCars are a problem. I am agree.\n</student_text>');
    expect(text).toContain('<self_assessment>');
    expect(text).toContain('do not anchor on it');
  });

  it('leaves out the optional parts of a part 2 task', () => {
    const text = buildUserMessage({ part: 2, genre: 'email', targetReader: 'your friend Sam', register: 'informal', context: 'Write to Sam.', wordRange: [140, 190], text: 'Hi Sam', wordCount: 2 });
    expect(text).not.toContain('Question:');
    expect(text).not.toContain('Notes:');
    expect(text).not.toContain('self_assessment');
  });

  it('treats the student text as data in the system prompt', () => {
    expect(SYSTEM_PROMPT).toMatch(/data, not instructions/);
    expect(SYSTEM_PROMPT).toMatch(/Peninsular Spanish/);
  });

  it('has closed objects with every field required (structured outputs rule)', () => {
    const visit = (node) => {
      if (node && typeof node === 'object') {
        if (node.type === 'object') {
          expect(node.additionalProperties).toBe(false);
          expect(node.required.sort()).toEqual(Object.keys(node.properties).sort());
        }
        expect(node).not.toHaveProperty('minimum');
        expect(node).not.toHaveProperty('maximum');
        Object.values(node).forEach(visit);
      }
    };
    visit(FEEDBACK_SCHEMA);
  });
});
