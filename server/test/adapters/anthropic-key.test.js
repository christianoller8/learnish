// testKey checks every distinct model of the configuration; only the Writing model decides the result (MEJORAS §2.3).
import { describe, expect, it } from 'vitest';
import { createAnthropicClient } from '../../src/adapters/anthropic/index.js';
import { AI_MODELS, AI_TIMEOUTS_MS } from '../../src/config.js';
import { AiError, KEY, createFakeSdk, sdkError } from './anthropic-fake-sdk.js';

function setup(config = {}) {
  const fake = createFakeSdk();
  const client = createAnthropicClient({ createSdkClient: fake.createSdkClient, AiError, ...config });
  return { fake, client };
}

describe('testKey', () => {
  it('retrieves each distinct model once, the Writing one first, with one SDK client', async () => {
    const { fake, client } = setup();
    expect(await client.testKey(KEY)).toEqual({ ok: true, unavailableModels: [] });
    expect(fake.calls.retrieve).toEqual([AI_MODELS.writing, AI_MODELS.explain]);
    expect(fake.calls.clients).toEqual([{ apiKey: KEY, timeoutMs: AI_TIMEOUTS_MS.writing }]);
  });

  it('retrieves every model of a configuration with four different ones', async () => {
    const models = { writing: 'm-write', explain: 'm-explain', generate: 'm-generate', speaking: 'm-speak' };
    const { fake, client } = setup({ models });
    await client.testKey(KEY);
    expect(fake.calls.retrieve).toEqual(['m-write', 'm-explain', 'm-generate', 'm-speak']);
  });

  it('reports a model the account cannot use without failing the key', async () => {
    const { fake, client } = setup();
    fake.failModel(AI_MODELS.explain, sdkError(404));
    expect(await client.testKey(KEY)).toEqual({ ok: true, unavailableModels: [AI_MODELS.explain] });
  });

  it('lists as unavailable any other model that fails, whatever the reason', async () => {
    const { fake, client } = setup();
    fake.failModel(AI_MODELS.explain, sdkError(403));
    expect((await client.testKey(KEY)).unavailableModels).toEqual([AI_MODELS.explain]);
    fake.failModel(AI_MODELS.explain, Object.assign(new Error('Connection error.'), { name: 'APIConnectionError' }));
    expect((await client.testKey(KEY)).unavailableModels).toEqual([AI_MODELS.explain]);
  });

  it.each([
    [401, 'AI_KEY_INVALID'],
    [402, 'AI_BILLING'],
    [404, 'AI_UNAVAILABLE'],
    [429, 'AI_RATE_LIMITED'],
    [500, 'AI_UNAVAILABLE'],
  ])('fails when the Writing model answers %i', async (status, code) => {
    const { fake, client } = setup();
    fake.failModel(AI_MODELS.writing, sdkError(status));
    expect(await client.testKey(KEY)).toMatchObject({ ok: false, code, message: expect.any(String) });
  });

  it('fails with AI_OFFLINE when there is no connection', async () => {
    const { fake, client } = setup();
    fake.failModel(AI_MODELS.writing, Object.assign(new Error('Connection error.'), { name: 'APIConnectionError' }));
    expect(await client.testKey(KEY)).toMatchObject({ ok: false, code: 'AI_OFFLINE' });
  });

  it('fails when the SDK cannot even be built', async () => {
    const client = createAnthropicClient({
      createSdkClient: () => {
        throw sdkError(401);
      },
      AiError,
    });
    expect(await client.testKey(KEY)).toMatchObject({ ok: false, code: 'AI_KEY_INVALID' });
  });
});
