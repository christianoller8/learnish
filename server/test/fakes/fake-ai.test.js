import { describe, expect, it } from 'vitest';
import { AiError } from '../../src/domain/errors.js';
import { PORT_METHODS } from '../../src/ports/index.js';
import { createFakeAi } from './io.js';

const KEY = 'sk-ant-test-0000';

describe('createFakeAi', () => {
  it('has every method of the AI port', () => {
    const ai = createFakeAi();
    for (const method of PORT_METHODS.ai) expect(typeof ai[method], method).toBe('function');
  });

  it('accepts any key by default and reports no unavailable model', async () => {
    expect(await createFakeAi().testKey(KEY)).toEqual({ ok: true, unavailableModels: [] });
  });

  it('still answers Writing with a sample when nothing is queued', async () => {
    const ai = createFakeAi();
    const result = await ai.reviewWriting({ text: 'x' }, KEY);
    expect(result.feedback.estimatedLevel).toBe('B2');
    expect(ai.calls).toHaveLength(1);
  });

  describe.each([
    ['nextExplain', 'explainMistake', 'explanation', 'explainCalls', { whyWrongEs: 'a', whyRightEs: 'b', tipEs: 'c' }, 'claude-haiku-5-5'],
    ['nextGenerate', 'generateTask', 'draft', 'generateCalls', { title: 'A draft' }, 'claude-opus-5-5'],
    ['nextSpeaking', 'reviewSpeaking', 'feedback', 'speakingCalls', { overallEs: 'Bien' }, 'claude-opus-5-5'],
  ])('%s', (queue, method, resultKey, callsKey, payload, model) => {
    it('returns the queued payload with the model and the usage of the port, and records the call', async () => {
      const ai = createFakeAi();
      expect(ai[queue](payload)).toBe(ai);
      const result = await ai[method]({ some: 'input' }, KEY);
      expect(result[resultKey]).toEqual(payload);
      expect(result.model).toBe(model);
      expect(result.usage).toEqual({ inputTokens: expect.any(Number), outputTokens: expect.any(Number), cacheReadTokens: 0, cacheWriteTokens: 0 });
      expect(ai[callsKey]).toEqual([{ input: { some: 'input' }, apiKey: KEY }]);
    });

    it('serves the queue in order and returns copies', async () => {
      const ai = createFakeAi();
      ai[queue]({ n: 1 })[queue]({ n: 2 });
      const first = await ai[method]({}, KEY);
      first[resultKey].n = 99;
      expect((await ai[method]({}, KEY))[resultKey]).toEqual({ n: 2 });
    });

    it('throws a queued error', async () => {
      const ai = createFakeAi();
      ai[queue](new AiError('AI_REFUSED'));
      await expect(ai[method]({}, KEY)).rejects.toMatchObject({ code: 'AI_REFUSED' });
    });

    it('answers AI_UNAVAILABLE when nothing is queued', async () => {
      await expect(createFakeAi()[method]({}, KEY)).rejects.toMatchObject({ code: 'AI_UNAVAILABLE' });
    });

    it('keeps its queue apart from the other features', async () => {
      const ai = createFakeAi();
      ai[queue](payload);
      for (const other of ['explainMistake', 'generateTask', 'reviewSpeaking'].filter((m) => m !== method)) {
        await expect(ai[other]({}, KEY), other).rejects.toMatchObject({ code: 'AI_UNAVAILABLE' });
      }
      expect((await ai[method]({}, KEY))[resultKey]).toEqual(payload);
    });
  });
});
