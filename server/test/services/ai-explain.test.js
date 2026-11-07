// AiStudyService.explain: "Explain this mistake" (MEJORAS R10): order of checks, cache, cap and ai_call log.
import { describe, expect, it } from 'vitest';
import { AiError } from '../../src/domain/errors.js';
import { fixtureContentBundle } from '../fakes/index.js';
import { EXPLANATION, KEY, aiEnv, codeOf, errorOf, play, rightAttempt, wrongAttempt } from './ai-helpers.js';

const DAY = '2026-11-05';

describe('explain: result', () => {
  it('asks Claude with the input of the attempt and returns the explanation', async () => {
    const env = aiEnv();
    const attemptId = wrongAttempt(env);
    env.ai.nextExplain(EXPLANATION);
    const { explanation } = await env.services.aiStudy.explain(attemptId);

    expect(explanation).toEqual({
      attemptId,
      questionId: 'rue-p2-001.1',
      model: 'claude-haiku-5-5',
      cached: false,
      ...EXPLANATION,
      createdAt: env.clock.now(),
    });
    expect(env.ai.explainCalls).toHaveLength(1);
    const { input, apiKey } = env.ai.explainCalls[0];
    expect(apiKey).toBe(KEY);
    expect(input).toMatchObject({ taskType: 'rue.p2', component: 'use-of-english', format: 'text', responseText: 'zzz', score: 0, maxScore: 1, reason: null });
    expect(input.correctAnswers).toEqual(env.adapters.content.getQuestion('rue-p2-001.1').key.answers);
    expect(input.explanationEs).toBe(env.adapters.content.getQuestion('rue-p2-001.1').explanationEs);
  });

  it('works for a multiple-choice question', async () => {
    const env = aiEnv();
    env.ai.nextExplain(EXPLANATION);
    const choice = await env.services.aiStudy.explain(wrongAttempt(env, 'rue-p1-001'));
    expect(choice.explanation.questionId).toBe('rue-p1-001.1');
    expect(env.ai.explainCalls[0].input).toMatchObject({ format: 'choice', responseText: expect.stringMatching(/^D\) /) });
  });

  it('works for a partly right answer', async () => {
    const env = aiEnv();
    const { results } = play(env, 'rue-p4-001', [{ questionId: 'rue-p4-001.1', response: { text: 'need finish' } }]);
    expect(results[0]).toMatchObject({ score: 1, maxScore: 2, partial: true });
    env.ai.nextExplain(EXPLANATION);
    await env.services.aiStudy.explain(results[0].attemptId);
    expect(env.ai.explainCalls[0].input).toMatchObject({ format: 'kwt', score: 1, maxScore: 2, responseText: 'need finish' });
  });

  it('trims every field to 600 characters at the end of a sentence', async () => {
    const env = aiEnv();
    const long = `${'Una frase de relleno bastante larga. '.repeat(30)}Final.`;
    env.ai.nextExplain({ whyWrongEs: long, whyRightEs: long, tipEs: 'Corto.' });
    const { explanation } = await env.services.aiStudy.explain(wrongAttempt(env));
    for (const field of ['whyWrongEs', 'whyRightEs']) {
      expect(explanation[field].length).toBeLessThanOrEqual(600);
      expect(explanation[field].endsWith('.')).toBe(true);
    }
    expect(explanation.tipEs).toBe('Corto.');
  });
});

describe('explain: the order of the checks', () => {
  it('404 for an unknown attempt', async () => {
    const env = aiEnv();
    expect(await codeOf(() => env.services.aiStudy.explain(999))).toBe('NOT_FOUND');
  });

  it('409 NOT_WRONG for an answer with the full score, before anything else is checked', async () => {
    const env = aiEnv({ key: false, consent: false });
    const attemptId = rightAttempt(env);
    const error = await errorOf(() => env.services.aiStudy.explain(attemptId));
    expect(error).toMatchObject({ code: 'NOT_WRONG', message: 'Esta respuesta ya es correcta.' });
  });

  it('409 AI_KEY_MISSING without a saved key, then AI_CONSENT_REQUIRED without consent', async () => {
    const env = aiEnv({ key: false, consent: false });
    const attemptId = wrongAttempt(env);
    expect(await errorOf(() => env.services.aiStudy.explain(attemptId))).toMatchObject({ code: 'AI_KEY_MISSING', message: expect.stringContaining('Ajustes') });
    env.adapters.secrets.setApiKey(KEY, env.clock.now());
    expect(await errorOf(() => env.services.aiStudy.explain(attemptId))).toMatchObject({ code: 'AI_CONSENT_REQUIRED', message: expect.stringContaining('Anthropic') });
    expect(env.ai.explainCalls).toHaveLength(0);
  });

  it('asks for the key before it serves a cached explanation', async () => {
    const env = aiEnv();
    const attemptId = wrongAttempt(env);
    env.ai.nextExplain(EXPLANATION);
    await env.services.aiStudy.explain(attemptId);
    env.adapters.secrets.clearApiKey();
    expect(await codeOf(() => env.services.aiStudy.explain(attemptId))).toBe('AI_KEY_MISSING');
  });

  it('429 AI_DAILY_LIMIT after 30 billable calls today, with its message', async () => {
    const env = aiEnv();
    const attemptId = wrongAttempt(env);
    for (let i = 0; i < 30; i += 1) env.adapters.aiUsage.insertCall({ feature: 'explain', dayKey: DAY, model: 'claude-haiku-5-5', requestedAt: env.clock.now() });
    const error = await errorOf(() => env.services.aiStudy.explain(attemptId));
    expect(error).toMatchObject({ code: 'AI_DAILY_LIMIT', message: 'Has llegado al límite de 30 explicaciones al día.' });
    expect(env.ai.explainCalls).toHaveLength(0);
  });

  it('still serves a cached explanation at the limit, and tomorrow the cap is fresh', async () => {
    const env = aiEnv();
    const attemptId = wrongAttempt(env);
    env.ai.nextExplain(EXPLANATION);
    await env.services.aiStudy.explain(attemptId);
    for (let i = 0; i < 30; i += 1) env.adapters.aiUsage.insertCall({ feature: 'explain', dayKey: DAY, model: 'claude-haiku-5-5', requestedAt: env.clock.now() });
    expect((await env.services.aiStudy.explain(attemptId)).explanation.cached).toBe(true);
    env.clock.advance(24 * 60 * 60 * 1000);
    const other = wrongAttempt(env, 'rue-p1-001');
    env.ai.nextExplain(EXPLANATION);
    expect((await env.services.aiStudy.explain(other)).explanation.cached).toBe(false);
  });
});

describe('explain: cache by question and answer', () => {
  it('returns the stored explanation without calling Claude or using the cap', async () => {
    const env = aiEnv();
    const attemptId = wrongAttempt(env);
    env.ai.nextExplain(EXPLANATION);
    const first = (await env.services.aiStudy.explain(attemptId)).explanation;
    const second = (await env.services.aiStudy.explain(attemptId)).explanation;
    expect(second).toEqual({ ...first, cached: true });
    expect(env.ai.explainCalls).toHaveLength(1);
    expect(env.adapters.aiUsage.countBilledForDay('explain', DAY)).toBe(1);
  });

  it('shares one explanation between attempts with the same answer', async () => {
    const env = aiEnv();
    const first = wrongAttempt(env);
    env.ai.nextExplain(EXPLANATION);
    await env.services.aiStudy.explain(first);
    const again = wrongAttempt(env);
    const { explanation } = await env.services.aiStudy.explain(again);
    expect(explanation).toMatchObject({ attemptId: again, cached: true });
    expect(env.ai.explainCalls).toHaveLength(1);
  });

  it('asks again for a different answer to the same question', async () => {
    const env = aiEnv();
    const first = wrongAttempt(env);
    env.ai.nextExplain(EXPLANATION).nextExplain({ ...EXPLANATION, tipEs: 'Otro truco.' });
    await env.services.aiStudy.explain(first);
    const { sessionId } = play(env, 'rue-p2-001', [{ questionId: 'rue-p2-001.1', response: { text: 'another' } }]);
    expect(sessionId).toBeGreaterThan(0);
    const attempt = env.adapters.attempts.listSessionAttempts(sessionId)[0];
    const { explanation } = await env.services.aiStudy.explain(attempt.id);
    expect(explanation).toMatchObject({ cached: false, tipEs: 'Otro truco.' });
    expect(env.ai.explainCalls).toHaveLength(2);
  });

  it('replaces the explanation when the key or the official explanation changed', async () => {
    const env = aiEnv();
    const attemptId = wrongAttempt(env);
    env.ai.nextExplain(EXPLANATION);
    await env.services.aiStudy.explain(attemptId);

    const bundle = fixtureContentBundle();
    bundle.questions.find((q) => q.id === 'rue-p2-001.1').explanationEs = "Nueva explicación oficial: 'get round to' es la expresión fija.";
    env.adapters.content.replaceAll(bundle, { hash: 'changed', loadedAt: env.clock.now() });

    env.ai.nextExplain({ ...EXPLANATION, tipEs: 'Truco nuevo.' });
    const { explanation } = await env.services.aiStudy.explain(attemptId);
    expect(explanation).toMatchObject({ cached: false, tipEs: 'Truco nuevo.' });
    expect((await env.services.aiStudy.explain(attemptId)).explanation).toMatchObject({ cached: true, tipEs: 'Truco nuevo.' });
    expect(env.ai.explainCalls).toHaveLength(2);
  });

  it('treats two spellings the grader sees as one answer as the same answer', async () => {
    const env = aiEnv();
    const a = play(env, 'rue-p2-001', [{ questionId: 'rue-p2-001.1', response: { text: 'Roond' } }]);
    const b = play(env, 'rue-p2-001', [{ questionId: 'rue-p2-001.1', response: { text: ' roond! ' } }]);
    env.ai.nextExplain(EXPLANATION);
    await env.services.aiStudy.explain(a.results[0].attemptId);
    expect((await env.services.aiStudy.explain(b.results[0].attemptId)).explanation.cached).toBe(true);
  });
});

describe('explain: the ai_call log', () => {
  it('logs a successful call with its tokens, model and attempt', async () => {
    const env = aiEnv();
    const attemptId = wrongAttempt(env);
    env.ai.nextExplain(EXPLANATION);
    await env.services.aiStudy.explain(attemptId);
    expect(env.adapters.aiUsage.usageForDay(DAY)).toEqual([
      { feature: 'explain', calls: 1, billedCalls: 1, inputTokens: 900, outputTokens: 250, cacheReadTokens: 0, cacheWriteTokens: 0 },
    ]);
  });

  it('does not log cached answers', async () => {
    const env = aiEnv();
    const attemptId = wrongAttempt(env);
    env.ai.nextExplain(EXPLANATION);
    await env.services.aiStudy.explain(attemptId);
    await env.services.aiStudy.explain(attemptId);
    expect(env.adapters.aiUsage.usageForDay(DAY)[0].calls).toBe(1);
  });

  it('counts a refusal or a bad answer against the cap, and an outage or a bad key does not', async () => {
    const env = aiEnv();
    const attemptId = wrongAttempt(env);
    env.ai.nextExplain(new AiError('AI_OFFLINE')).nextExplain(new AiError('AI_KEY_INVALID')).nextExplain(new AiError('AI_REFUSED')).nextExplain(new AiError('AI_BAD_RESPONSE'));
    expect(await codeOf(() => env.services.aiStudy.explain(attemptId))).toBe('AI_OFFLINE');
    expect(await codeOf(() => env.services.aiStudy.explain(attemptId))).toBe('AI_KEY_INVALID');
    expect(env.adapters.aiUsage.countBilledForDay('explain', DAY)).toBe(0);
    expect(await codeOf(() => env.services.aiStudy.explain(attemptId))).toBe('AI_REFUSED');
    expect(await codeOf(() => env.services.aiStudy.explain(attemptId))).toBe('AI_BAD_RESPONSE');
    expect(env.adapters.aiUsage.countBilledForDay('explain', DAY)).toBe(2);
    expect(env.adapters.aiUsage.usageForDay(DAY)[0]).toMatchObject({ calls: 4, billedCalls: 2 });
  });

  it('does not store anything when Claude fails', async () => {
    const env = aiEnv();
    const attemptId = wrongAttempt(env);
    env.ai.nextExplain(new AiError('AI_REFUSED'));
    await codeOf(() => env.services.aiStudy.explain(attemptId));
    expect(env.adapters.aiUsage.getExplanation('rue-p2-001.1', 'text:zzz')).toBeNull();
  });

  it('turns an explain left pending by a stopped server into an error that is not billed (only the generation features bill a lost call)', async () => {
    const env = aiEnv();
    const attemptId = wrongAttempt(env);
    env.adapters.aiUsage.insertCall({ feature: 'explain', dayKey: DAY, model: 'claude-haiku-5-5', requestedAt: env.clock.now() - 11 * 60_000 });
    env.ai.nextExplain(EXPLANATION);
    await env.services.aiStudy.explain(attemptId);
    expect(env.adapters.aiUsage.usageForDay(DAY)[0]).toMatchObject({ calls: 2 });
    expect(env.adapters.aiUsage.hasPending('explain', 0)).toBe(false);
    expect(env.adapters.aiUsage.countBilledForDay('explain', DAY)).toBe(1); // only the call that answered
  });
});

describe('explain: errors from Claude', () => {
  it.each([
    ['AI_KEY_INVALID', 422],
    ['AI_BILLING', 422],
    ['AI_RATE_LIMITED', 503],
    ['AI_UNAVAILABLE', 503],
    ['AI_OFFLINE', 503],
    ['AI_REFUSED', 502],
    ['AI_BAD_RESPONSE', 502],
  ])('%s becomes a DomainError of the same code with a Spanish message', async (code) => {
    const env = aiEnv();
    const attemptId = wrongAttempt(env);
    env.ai.nextExplain(new AiError(code));
    const error = await errorOf(() => env.services.aiStudy.explain(attemptId));
    expect(error).toMatchObject({ name: 'DomainError', code });
    expect(error.message).toMatch(/[a-záéíóúñ]/);
    expect(error.message).not.toBe(code);
  });

  it('says what could not be explained when Claude refuses', async () => {
    const env = aiEnv();
    const attemptId = wrongAttempt(env);
    env.ai.nextExplain(new AiError('AI_REFUSED'));
    expect((await errorOf(() => env.services.aiStudy.explain(attemptId))).message).toMatch(/explicar/);
  });

  it('keeps retry-after of a rate limit', async () => {
    const env = aiEnv();
    const attemptId = wrongAttempt(env);
    env.ai.nextExplain(new AiError('AI_RATE_LIMITED', { retryAfterSeconds: 30 }));
    expect((await errorOf(() => env.services.aiStudy.explain(attemptId))).details).toEqual({ retryAfterSeconds: 30 });
  });

  it('treats an unexpected failure as unavailable', async () => {
    const env = aiEnv();
    const attemptId = wrongAttempt(env);
    env.ai.explainMistake = async () => {
      throw new Error('boom');
    };
    expect(await codeOf(() => env.services.aiStudy.explain(attemptId))).toBe('AI_UNAVAILABLE');
    expect(env.adapters.aiUsage.usageForDay(DAY)[0]).toMatchObject({ calls: 1, billedCalls: 0 });
  });

  it('refuses a second request for the same answer while the first is running, and frees it afterwards', async () => {
    const env = aiEnv();
    const attemptId = wrongAttempt(env);
    env.ai.nextExplain(EXPLANATION).nextExplain(EXPLANATION);
    const settled = await Promise.allSettled([env.services.aiStudy.explain(attemptId), env.services.aiStudy.explain(attemptId)]);
    expect(settled.map((s) => s.status)).toEqual(['fulfilled', 'rejected']);
    expect(settled[1].reason).toMatchObject({ code: 'AI_IN_PROGRESS' });
    expect(env.ai.explainCalls).toHaveLength(1);

    const env2 = aiEnv();
    const attempt2 = wrongAttempt(env2);
    env2.ai.nextExplain(new AiError('AI_OFFLINE')).nextExplain(EXPLANATION);
    await codeOf(() => env2.services.aiStudy.explain(attempt2));
    expect((await env2.services.aiStudy.explain(attempt2)).explanation.cached).toBe(false);
  });
});
