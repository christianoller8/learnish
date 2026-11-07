// AiStudyService accounting: what a paid call costs, whatever happens around it (billed() in ai-study.js).
import { describe, expect, it, vi } from 'vitest';
import { sampleDraft } from '../../src/adapters/anthropic/fake-drafts.js';
import { AiError } from '../../src/domain/errors.js';
import { AI_PENDING_TIMEOUT_MS } from '../../src/services/writing.js';
import { aiEnv, codeOf, errorOf } from './ai-helpers.js';

const DAY = '2026-11-05';
const timedOut = (usage) => Object.assign(new AiError('AI_OFFLINE'), { timedOut: true, ...(usage ? { usage } : {}) });
const generate = (env) => env.services.aiStudy.generate({ type: 'rue.p2' });

describe('billing of failed calls', () => {
  it('counts a timeout of generate against the cap, but keeps the offline code for the client', async () => {
    const env = aiEnv();
    env.ai.nextGenerate(timedOut());
    expect(await codeOf(() => generate(env))).toBe('AI_OFFLINE');
    expect(env.adapters.aiUsage.countBilledForDay('generate', DAY)).toBe(1);
  });

  it('does not count a plain outage', async () => {
    const env = aiEnv();
    env.ai.nextGenerate(new AiError('AI_OFFLINE'));
    await codeOf(() => generate(env));
    expect(env.adapters.aiUsage.countBilledForDay('generate', DAY)).toBe(0);
  });

  it('keeps the tokens of a refused or unusable answer', async () => {
    const env = aiEnv();
    env.ai.nextGenerate(Object.assign(new AiError('AI_BAD_RESPONSE'), { usage: { inputTokens: 1200, outputTokens: 7000, cacheReadTokens: 0, cacheWriteTokens: 0 } }));
    await codeOf(() => generate(env));
    expect(env.adapters.aiUsage.usageForDay(DAY)).toEqual([expect.objectContaining({ feature: 'generate', inputTokens: 1200, outputTokens: 7000, billedCalls: 1 })]);
  });

  it('keeps counting a pending call that expired, because Anthropic may have charged it', () => {
    const env = aiEnv();
    const now = env.clock.now();
    env.adapters.aiUsage.insertCall({ feature: 'generate', dayKey: DAY, model: 'm', requestedAt: now - AI_PENDING_TIMEOUT_MS - 1000 });
    expect(env.adapters.aiUsage.countBilledForDay('generate', DAY)).toBe(1);
    env.adapters.aiUsage.expirePending({ olderThan: now - AI_PENDING_TIMEOUT_MS, finishedAt: now });
    expect(env.adapters.aiUsage.countBilledForDay('generate', DAY)).toBe(1);
  });
});

describe('local failures after a paid call', () => {
  it('records the call as ok with its tokens, logs the failure and does not call it unavailable', async () => {
    const log = { warn: vi.fn(), error: vi.fn() };
    const env = aiEnv({ log });
    env.ai.nextGenerate(sampleDraft('rue.p2'));
    env.adapters.generated.nextSequence = () => {
      throw new Error('disk full');
    };
    const error = await errorOf(() => generate(env));
    expect(error).toMatchObject({ message: 'disk full' });
    expect(error.code).not.toBe('AI_UNAVAILABLE');
    expect(env.adapters.aiUsage.usageForDay(DAY)).toEqual([expect.objectContaining({ feature: 'generate', billedCalls: 1, inputTokens: 3000, outputTokens: 6000 })]);
    expect(log.error).toHaveBeenCalledWith(expect.stringContaining('disk full'));
  });
});

describe('pending windows', () => {
  it('a generation is still running for as long as its pending row can live', async () => {
    const env = aiEnv();
    const now = env.clock.now();
    env.adapters.aiUsage.insertCall({ feature: 'generate', dayKey: DAY, model: 'm', requestedAt: now - AI_PENDING_TIMEOUT_MS + 60_000 });
    expect(await codeOf(() => generate(env))).toBe('AI_IN_PROGRESS');
  });
});
