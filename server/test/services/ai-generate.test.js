// AiStudyService generation: validated exercises written by Claude and stored apart from content/ (MEJORAS R18).
import { describe, expect, it } from 'vitest';
import { sampleDraft } from '../../src/adapters/anthropic/fake-drafts.js';
import { GENERATION_TYPES } from '../../src/content-schema/generation.js';
import { AiError } from '../../src/domain/errors.js';
import { aiEnv, codeOf, errorOf } from './ai-helpers.js';

const DAY = '2026-11-05';

/** A Part 2 draft that the content validator rejects: two answers that normalise to the same word. */
function invalidDraft() {
  const draft = sampleDraft('rue.p2');
  draft.questions[0].answers = ['take', 'Take'];
  return draft;
}

const generate = (env, input = { type: 'rue.p2' }) => env.services.aiStudy.generate(input);

describe('generate: result', () => {
  it('stores a validated task as rue-p2-ai-0001 in the generated pool and returns its summary', async () => {
    const env = aiEnv();
    env.ai.nextGenerate(sampleDraft('rue.p2'));
    const { task } = await generate(env);

    expect(task).toMatchObject({
      id: 'rue-p2-ai-0001',
      type: 'rue.p2',
      title: 'A week in the kitchen',
      difficulty: 2,
      topic: null,
      status: 'active',
      questionCount: 8,
      createdAt: env.clock.now(),
      model: 'claude-opus-5-5',
      flagNote: null,
      progress: { sessions: 0, completedSessions: 0, bestScore: null, bestMax: null, lastAt: null },
    });
    expect(Array.isArray(task.warnings)).toBe(true);

    const stored = env.adapters.generated.getTask('rue-p2-ai-0001');
    expect(stored).toMatchObject({ pool: 'generated', paper: 'rue', part: 2, status: 'active', model: 'claude-opus-5-5' });
    expect(stored.tags.at(-1)).toBe('ai-generated');
    expect(stored.publicPayload).toMatchObject({ id: 'rue-p2-ai-0001', pool: 'generated', type: 'rue.p2' });
  });

  it('keeps the answers out of the public payload and the keys in the questions', async () => {
    const env = aiEnv();
    env.ai.nextGenerate(sampleDraft('rue.p2'));
    await generate(env);
    const stored = env.adapters.generated.getTask('rue-p2-ai-0001');
    expect(JSON.stringify(stored.publicPayload)).not.toMatch(/explanationEs|"answers"/);
    const questions = env.adapters.generated.listQuestions('rue-p2-ai-0001');
    expect(questions).toHaveLength(8);
    expect(questions[0]).toMatchObject({ id: 'rue-p2-ai-0001.1', taskId: 'rue-p2-ai-0001', n: 1, component: 'use-of-english', format: 'text', marks: 1, key: { kind: 'text', answers: ['take'] } });
    expect(questions[0].context).toMatchObject({ kind: 'gap-text' });
  });

  it.each(GENERATION_TYPES)('generates and stores a valid %s', async (type) => {
    const env = aiEnv();
    env.ai.nextGenerate(sampleDraft(type));
    const { task } = await generate(env, { type });
    expect(task.id).toBe(`${type.replace('.', '-')}-ai-0001`);
    expect(env.adapters.generated.listQuestions(task.id).length).toBe(task.questionCount);
  });

  it('keeps the evidence of Part 5 questions server side', async () => {
    const env = aiEnv();
    env.ai.nextGenerate(sampleDraft('rue.p5'));
    const { task } = await generate(env, { type: 'rue.p5' });
    expect(env.adapters.generated.listQuestions(task.id)[0].evidence).toMatch(/swarms/);
    expect(env.adapters.generated.getTask(task.id).publicPayload.questions[0]).not.toHaveProperty('evidence');
  });

  it('saves the warnings of the validator with the task', async () => {
    const env = aiEnv();
    env.ai.nextGenerate(sampleDraft('rue.p5'));
    const { task } = await generate(env, { type: 'rue.p5' });
    expect(task.warnings.some((w) => /words; expected 550-750/.test(w))).toBe(true);
  });

  it('passes the type, difficulty and topic to Claude, with the titles to avoid', async () => {
    const env = aiEnv();
    env.ai.nextGenerate(sampleDraft('rue.p2'));
    await generate(env, { type: 'rue.p2', difficulty: 3, topic: '  urban gardening ' });
    const { input, apiKey } = env.ai.generateCalls[0];
    expect(apiKey).toMatch(/^sk-ant-/);
    expect(input).toMatchObject({ type: 'rue.p2', difficulty: 3, topic: 'urban gardening', repair: null });
    expect(input.avoidTitles).toEqual([env.adapters.content.getTask('rue-p2-001').title]);
    expect((await env.services.aiStudy.listGenerated({})).items[0].topic).toBe('urban gardening');
  });

  it('asks for difficulty 2 and no topic by default, and avoids the titles generated before', async () => {
    const env = aiEnv();
    env.ai.nextGenerate(sampleDraft('rue.p2')).nextGenerate(sampleDraft('rue.p2'));
    await generate(env);
    await generate(env);
    expect(env.ai.generateCalls[0].input).toMatchObject({ difficulty: 2, topic: null });
    expect(env.ai.generateCalls[1].input.avoidTitles).toEqual(['A week in the kitchen', env.adapters.content.getTask('rue-p2-001').title]);
  });

  it('only avoids titles of the same type', async () => {
    const env = aiEnv();
    env.ai.nextGenerate(sampleDraft('rue.p1')).nextGenerate(sampleDraft('rue.p2'));
    await generate(env, { type: 'rue.p1' });
    await generate(env, { type: 'rue.p2' });
    expect(env.ai.generateCalls[1].input.avoidTitles).not.toContain('Finding a balance');
  });

  it('asks for at most 30 titles to avoid', async () => {
    const env = aiEnv();
    for (let i = 0; i < 35; i += 1) {
      const draft = sampleDraft('rue.p2');
      draft.title = `Draft number ${i}`;
      env.adapters.generated.insert(
        { id: `rue-p2-ai-${String(i + 100).padStart(4, '0')}`, type: 'rue.p2', title: draft.title, difficulty: 2, tags: ['ai-generated'], topic: null, source: {}, publicPayload: {}, warnings: [], model: 'm', createdAt: 100 + i },
        [],
      );
    }
    env.ai.nextGenerate(sampleDraft('rue.p2'));
    await generate(env);
    expect(env.ai.generateCalls[0].input.avoidTitles).toHaveLength(30);
  });

  it('logs the call with its tokens', async () => {
    const env = aiEnv();
    env.ai.nextGenerate(sampleDraft('rue.p2'));
    await generate(env);
    expect(env.adapters.aiUsage.usageForDay(DAY)).toEqual([
      { feature: 'generate', calls: 1, billedCalls: 1, inputTokens: 3000, outputTokens: 6000, cacheReadTokens: 0, cacheWriteTokens: 0 },
    ]);
  });
});

describe('generate: input and requirements', () => {
  it('rejects types it cannot generate, bad difficulties and long topics', async () => {
    const env = aiEnv();
    expect(await codeOf(() => generate(env, { type: 'rue.p6' }))).toBe('VALIDATION_ERROR');
    expect(await codeOf(() => generate(env, { type: 'writing.p1' }))).toBe('VALIDATION_ERROR');
    expect(await codeOf(() => generate(env, { type: 'rue.p2', difficulty: 4 }))).toBe('VALIDATION_ERROR');
    expect(await codeOf(() => generate(env, { type: 'rue.p2', topic: 'x'.repeat(61) }))).toBe('VALIDATION_ERROR');
    expect(env.ai.generateCalls).toHaveLength(0);
  });

  it('treats a blank topic as no topic', async () => {
    const env = aiEnv();
    env.ai.nextGenerate(sampleDraft('rue.p2'));
    await generate(env, { type: 'rue.p2', topic: '   ' });
    expect(env.ai.generateCalls[0].input.topic).toBeNull();
  });

  it('409 AI_KEY_MISSING without a key, then AI_CONSENT_REQUIRED without consent', async () => {
    const env = aiEnv({ key: false, consent: false });
    expect(await errorOf(() => generate(env))).toMatchObject({ code: 'AI_KEY_MISSING', message: expect.stringContaining('Ajustes') });
    env.adapters.secrets.setApiKey('sk-ant-test-key-1234567890', 1);
    expect(await errorOf(() => generate(env))).toMatchObject({ code: 'AI_CONSENT_REQUIRED', message: expect.stringContaining('Anthropic') });
    expect(env.ai.generateCalls).toHaveLength(0);
  });

  it('409 AI_IN_PROGRESS while a generation started in the last 10 minutes is pending', async () => {
    const env = aiEnv();
    env.adapters.aiUsage.insertCall({ feature: 'generate', dayKey: DAY, model: 'claude-opus-5-5', requestedAt: env.clock.now() - 60_000 });
    expect(await codeOf(() => generate(env))).toBe('AI_IN_PROGRESS');
    env.clock.advance(10 * 60_000);
    env.ai.nextGenerate(sampleDraft('rue.p2'));
    expect((await generate(env)).task.id).toBe('rue-p2-ai-0001');
  });

  it('refuses a second request while the first is still running', async () => {
    const env = aiEnv();
    env.ai.nextGenerate(sampleDraft('rue.p2')).nextGenerate(sampleDraft('rue.p2'));
    const settled = await Promise.allSettled([generate(env), generate(env)]);
    expect(settled.map((s) => s.status)).toEqual(['fulfilled', 'rejected']);
    expect(settled[1].reason).toMatchObject({ code: 'AI_IN_PROGRESS' });
    expect(env.ai.generateCalls).toHaveLength(1);
  });

  it('429 AI_DAILY_LIMIT after 5 generations today, and repairs do not use the cap', async () => {
    const env = aiEnv();
    for (let i = 0; i < 5; i += 1) {
      env.ai.nextGenerate(sampleDraft('rue.p2'));
      await generate(env);
    }
    env.adapters.aiUsage.insertCall({ feature: 'generate_repair', dayKey: DAY, model: 'claude-opus-5-5', requestedAt: 1 });
    const error = await errorOf(() => generate(env));
    expect(error).toMatchObject({ code: 'AI_DAILY_LIMIT', message: 'Has llegado al límite de 5 ejercicios generados al día.' });
    expect(env.ai.generateCalls).toHaveLength(5);
  });
});

describe('generate: repair', () => {
  it('asks once more with the previous draft and the problems, without using the cap', async () => {
    const env = aiEnv();
    const first = invalidDraft();
    env.ai.nextGenerate(first).nextGenerate(sampleDraft('rue.p2'));
    const { task } = await generate(env);

    expect(task.id).toBe('rue-p2-ai-0001');
    expect(env.ai.generateCalls).toHaveLength(2);
    const { repair } = env.ai.generateCalls[1].input;
    expect(repair.previous).toEqual(first);
    expect(repair.issues.length).toBeGreaterThan(0);
    expect(repair.issues.length).toBeLessThanOrEqual(10);
    expect(repair.issues.join('\n')).toMatch(/\/questions\/0\/answers/);
    expect(env.ai.generateCalls[0].input.repair).toBeNull();

    expect(env.adapters.aiUsage.usageForDay(DAY).map((r) => [r.feature, r.calls])).toEqual([['generate', 1], ['generate_repair', 1]]);
    expect(env.adapters.aiUsage.countBilledForDay('generate', DAY)).toBe(1);
  });

  it('saves the model of the draft that was kept', async () => {
    const env = aiEnv();
    env.ai.nextGenerate(invalidDraft()).nextGenerate(sampleDraft('rue.p2'));
    await generate(env);
    expect(env.adapters.generated.getTask('rue-p2-ai-0001').model).toBe('claude-opus-5-5');
  });

  it('502 AI_BAD_RESPONSE with the issues when the second draft is also invalid, and stores nothing', async () => {
    const env = aiEnv();
    env.ai.nextGenerate(invalidDraft()).nextGenerate(invalidDraft());
    const error = await errorOf(() => generate(env));
    expect(error).toMatchObject({ code: 'AI_BAD_RESPONSE' });
    expect(error.details.issues.length).toBeGreaterThan(0);
    expect(error.details.issues.length).toBeLessThanOrEqual(5);
    expect(error.details.issues[0]).toMatch(/answers/);
    expect(env.adapters.generated.list()).toEqual([]);
    expect(env.ai.generateCalls).toHaveLength(2);
  });

  it('never reuses the number of a failed generation', async () => {
    const env = aiEnv();
    env.ai.nextGenerate(invalidDraft()).nextGenerate(invalidDraft());
    await codeOf(() => generate(env));
    env.ai.nextGenerate(sampleDraft('rue.p2'));
    expect((await generate(env)).task.id).toBe('rue-p2-ai-0002');
  });

  it('treats a draft with the wrong structure like any other invalid draft', async () => {
    const env = aiEnv();
    env.ai.nextGenerate({ title: 'Only a title' }).nextGenerate(sampleDraft('rue.p2'));
    expect((await generate(env)).task.id).toBe('rue-p2-ai-0001');
    expect(env.ai.generateCalls[1].input.repair.issues.join('\n')).toMatch(/text|questions/);
  });

  it('does not repair when the first call itself failed', async () => {
    const env = aiEnv();
    env.ai.nextGenerate(new AiError('AI_REFUSED'));
    expect(await codeOf(() => generate(env))).toBe('AI_REFUSED');
    expect(env.ai.generateCalls).toHaveLength(1);
  });
});

describe('generate: errors from Claude', () => {
  it('counts a refusal against the cap, an outage not, and keeps the number free', async () => {
    const env = aiEnv();
    env.ai.nextGenerate(new AiError('AI_OFFLINE')).nextGenerate(new AiError('AI_REFUSED'));
    expect(await codeOf(() => generate(env))).toBe('AI_OFFLINE');
    expect(env.adapters.aiUsage.countBilledForDay('generate', DAY)).toBe(0);
    expect(await errorOf(() => generate(env))).toMatchObject({ code: 'AI_REFUSED', message: expect.stringMatching(/generar/) });
    expect(env.adapters.aiUsage.countBilledForDay('generate', DAY)).toBe(1);
    expect(env.adapters.generated.list()).toEqual([]);
    env.ai.nextGenerate(sampleDraft('rue.p2'));
    expect((await generate(env)).task.id).toBe('rue-p2-ai-0001');
  });

  it('frees the guard when the call fails, so a retry is possible straight away', async () => {
    const env = aiEnv();
    env.ai.nextGenerate(new AiError('AI_UNAVAILABLE')).nextGenerate(sampleDraft('rue.p2'));
    await codeOf(() => generate(env));
    expect((await generate(env)).task.id).toBe('rue-p2-ai-0001');
  });

  it('keeps retry-after of a rate limit', async () => {
    const env = aiEnv();
    env.ai.nextGenerate(new AiError('AI_RATE_LIMITED', { retryAfterSeconds: 45 }));
    expect((await errorOf(() => generate(env))).details).toEqual({ retryAfterSeconds: 45 });
  });
});

describe('list, flag and delete', () => {
  async function two(env) {
    env.ai.nextGenerate(sampleDraft('rue.p2')).nextGenerate(sampleDraft('rue.p1'));
    await generate(env);
    env.clock.advance(1000);
    await generate(env, { type: 'rue.p1' });
  }

  it('lists the newest first with the usage of today', async () => {
    const env = aiEnv();
    await two(env);
    const { items, usage } = await env.services.aiStudy.listGenerated({});
    expect(items.map((t) => t.id)).toEqual(['rue-p1-ai-0002', 'rue-p2-ai-0001']);
    expect(usage).toEqual({ usedToday: 2, dailyLimit: 5 });
  });

  it('filters by type and by status', async () => {
    const env = aiEnv();
    await two(env);
    expect((await env.services.aiStudy.listGenerated({ type: 'rue.p2' })).items.map((t) => t.id)).toEqual(['rue-p2-ai-0001']);
    await env.services.aiStudy.updateGenerated('rue-p1-ai-0002', { status: 'flagged', note: 'La clave 3 dudosa.' });
    expect((await env.services.aiStudy.listGenerated({ status: 'flagged' })).items.map((t) => t.id)).toEqual(['rue-p1-ai-0002']);
    expect((await env.services.aiStudy.listGenerated({ status: 'active' })).items.map((t) => t.id)).toEqual(['rue-p2-ai-0001']);
  });

  it('flags with a note, unflags and drops the note', async () => {
    const env = aiEnv();
    await two(env);
    const flagged = await env.services.aiStudy.updateGenerated('rue-p2-ai-0001', { status: 'flagged', note: '  Ambigua.  ' });
    expect(flagged.task).toMatchObject({ id: 'rue-p2-ai-0001', status: 'flagged', flagNote: 'Ambigua.' });
    const back = await env.services.aiStudy.updateGenerated('rue-p2-ai-0001', { status: 'active', note: 'ignored' });
    expect(back.task).toMatchObject({ status: 'active', flagNote: null });
  });

  it('flags without a note', async () => {
    const env = aiEnv();
    await two(env);
    expect((await env.services.aiStudy.updateGenerated('rue-p2-ai-0001', { status: 'flagged' })).task).toMatchObject({ status: 'flagged', flagNote: null });
  });

  it('404 for unknown ids and 400 for bad values', async () => {
    const env = aiEnv();
    await two(env);
    expect(await codeOf(() => env.services.aiStudy.updateGenerated('rue-p2-ai-0099', { status: 'flagged' }))).toBe('NOT_FOUND');
    expect(await codeOf(() => env.services.aiStudy.removeGenerated('rue-p2-ai-0099'))).toBe('NOT_FOUND');
    expect(await codeOf(() => env.services.aiStudy.updateGenerated('rue-p2-ai-0001', { status: 'deleted' }))).toBe('VALIDATION_ERROR');
    expect(await codeOf(() => env.services.aiStudy.updateGenerated('rue-p2-ai-0001', { status: 'flagged', note: 'x'.repeat(501) }))).toBe('VALIDATION_ERROR');
  });

  it('deletes the task and its questions, and the next number goes on', async () => {
    const env = aiEnv();
    env.ai.nextGenerate(sampleDraft('rue.p2')).nextGenerate(sampleDraft('rue.p2'));
    await generate(env);
    await env.services.aiStudy.removeGenerated('rue-p2-ai-0001');
    expect(env.adapters.generated.getTask('rue-p2-ai-0001')).toBeNull();
    expect(env.adapters.generated.listQuestions('rue-p2-ai-0001')).toEqual([]);
    expect((await generate(env)).task.id).toBe('rue-p2-ai-0002');
  });
});
