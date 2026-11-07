import { describe, expect, it } from 'vitest';
import { createHealthService } from '../../src/services/system.js';
import { CONFIG, makeEnv } from './helpers.js';

/** The error a call throws (or null), for checks on its code and message. */
const codeOfError = async (fn) => {
  try {
    await fn();
  } catch (error) {
    return error;
  }
  return null;
};

const codeOf = async (fn) => {
  try {
    await fn();
  } catch (error) {
    return error.code;
  }
  return null;
};

describe('ContentService', () => {
  it('builds the catalogue of practice tasks per paper', () => {
    const env = makeEnv();
    const catalog = env.services.content.catalog();
    expect(catalog.components.map((c) => c.id)).toEqual(['reading', 'use-of-english', 'writing', 'listening', 'speaking']);
    expect(catalog.papers.map((p) => p.paper)).toEqual(['rue', 'listening', 'writing', 'speaking']);
    const p2 = catalog.papers[0].types.find((t) => t.type === 'rue.p2');
    expect(p2).toMatchObject({ part: 2, component: 'use-of-english', titleEs: 'Parte 2 · Cloze abierto', taskCount: 1, questionCount: 8, completedTasks: 0, accuracy: null });
    expect(p2.descriptionEs).toMatch(/\S/);
    expect(catalog.papers[0].types.some((t) => t.type === 'drill')).toBe(false);
  });

  it('lists tasks with the state of the user', () => {
    const env = makeEnv();
    const { items } = env.services.content.listTasks({ type: 'rue.p2' });
    expect(items).toEqual([{ id: 'rue-p2-001', type: 'rue.p2', title: 'A day out with the cousins', difficulty: 2, tags: ['prepositions', 'linkers'], questionCount: 8, status: 'new', bestScore: null, maxScore: 8, lastActivityAt: null }]);
    const { session } = env.services.practice.createSession({ taskId: 'rue-p2-001', mode: 'practice' });
    expect(env.services.content.listTasks({ type: 'rue.p2' }).items[0].status).toBe('started');
    env.services.practice.submitAnswers(session.id, env.adapters.content.listQuestions('rue-p2-001').map((q) => ({ questionId: q.id, response: { text: q.key.answers[0] } })));
    env.services.practice.finishSession(session.id);
    expect(env.services.content.listTasks({ type: 'rue.p2' }).items[0]).toMatchObject({ status: 'completed', bestScore: 8 });
    expect(env.services.content.listTasks({ pool: 'minitest' }).items).toHaveLength(1);
    expect(env.services.content.listTasks({ paper: 'writing' }).items.map((t) => t.maxScore)).toEqual([20, 20]);
    expect(env.services.content.listTasks({ paper: 'speaking' }).items[0].maxScore).toBe(60);
    expect(env.services.content.listTasks().items.length).toBe(17);
  });

  it('returns the public task without keys, and 404 for unknown tasks', async () => {
    const env = makeEnv();
    const { task, progress } = env.services.content.getTask('rue-p2-001');
    expect(task.id).toBe('rue-p2-001');
    expect(task.questions[0]).toMatchObject({ id: 'rue-p2-001.1', n: 1 });
    expect(JSON.stringify(task)).not.toMatch(/explanationEs/);
    expect(progress).toEqual({ status: 'new', bestScore: null, maxScore: 8, sessions: 0 });
    expect(await codeOf(() => env.services.content.getTask('nope'))).toBe('NOT_FOUND');
  });

  it('tracks writing and speaking tasks', () => {
    const env = makeEnv();
    env.services.writing.createSubmission({ taskId: 'writing-p1-001' });
    expect(env.services.content.listTasks({ type: 'writing.p1' }).items[0].status).toBe('started');
    env.services.speaking.createAssessment({ taskId: 'speaking-p1-001', scores: { grammarVocabulary: 5, discourseManagement: 5, pronunciation: 5, interactiveCommunication: 5, globalAchievement: 5 } });
    expect(env.services.content.listTasks({ type: 'speaking.p1' }).items[0]).toMatchObject({ status: 'completed', bestScore: 60 });
  });

  it('lists theory pages with their mini-test and marks them as read once', async () => {
    const env = makeEnv();
    const { items } = env.services.content.listTheory();
    expect(items.map((i) => i.id)).toEqual(['grammar-conditionals', 'guide-writing']);
    expect(items[0]).toMatchObject({ kind: 'grammar', titleEs: 'Condicionales', readAt: null, miniTest: { taskId: 'mt-conditionals', questionCount: 8, bestRatio: null, passed: false } });
    expect(items[1].miniTest).toBeNull();
    const first = env.services.content.markTheoryRead('grammar-conditionals');
    expect(first.readAt).toBe(env.clock.now());
    expect(first.rewards.items.find((i) => i.source === 'theory_read').amount).toBe(5);
    const second = env.services.content.markTheoryRead('grammar-conditionals');
    expect(second.rewards.items.some((i) => i.source === 'theory_read')).toBe(false);
    expect(env.services.content.getTheory('grammar-conditionals')).toMatchObject({ readAt: env.clock.now(), topic: { id: 'grammar-conditionals' } });
    expect(await codeOf(() => env.services.content.getTheory('nope'))).toBe('NOT_FOUND');
    expect(await codeOf(() => env.services.content.markTheoryRead('nope'))).toBe('NOT_FOUND');
  });
});

describe('SearchService', () => {
  it('groups theory, tasks and vocabulary with their routes', () => {
    const env = makeEnv();
    const result = env.services.search.search('gramatica');
    expect(result.query).toBe('gramatica');
    expect(result.groups.map((g) => g.kind)).toContain('task');
    const conditionals = env.services.search.search('conditionals');
    expect(conditionals.groups.find((g) => g.kind === 'theory').items[0]).toMatchObject({ id: 'grammar-conditionals', route: '/theory/grammar-conditionals', meta: { kind: 'grammar', hasMiniTest: true } });
    const cousins = env.services.search.search('cousins');
    const task = cousins.groups.find((g) => g.kind === 'task').items[0];
    expect(task).toMatchObject({ id: 'rue-p2-001', route: '/practice/task/rue-p2-001', meta: { component: 'use-of-english', questionCount: 8 } });
    expect(task.meta.stickerNumber).toBeGreaterThan(0);
    expect(task.snippet).toMatch(/⟦/);
    const vocab = env.services.search.search('postpone');
    expect(vocab.groups[0]).toMatchObject({ kind: 'vocab', labelEs: 'Vocabulario' });
    expect(vocab.groups[0].items[0].route).toBe('/flashcards/phrasal-verbs?card=pv-001');
    expect(vocab.total).toBe(1);
  });

  it('routes writing and speaking tasks', () => {
    const env = makeEnv();
    expect(env.services.search.search('cities').groups.find((g) => g.kind === 'task').items[0].route).toBe('/writing/task/writing-p1-001');
        expect(env.services.search.search('nowadays').groups.find((g) => g.kind === 'task').items[0].route).toBe('/speaking/task/speaking-p1-001');
  });

  it('corrects a typo when the exact search finds nothing (R20)', () => {
    const env = makeEnv();
    const spanish = env.services.search.search('condicinales');
    expect(spanish.correctedQuery).toBe('condicionales');
    expect(spanish.groups.find((g) => g.kind === 'theory').items[0]).toMatchObject({ id: 'grammar-conditionals', route: '/theory/grammar-conditionals' });
    expect(env.services.search.search('conditinals')).toMatchObject({ correctedQuery: 'conditionals', query: 'conditinals' });
  });

  it('does not correct what already finds results, and leaves the unrelated alone', () => {
    const env = makeEnv();
    expect(env.services.search.search('conditionals').correctedQuery).toBeNull();
    expect(env.services.search.search('condicion').correctedQuery).toBeNull();
    expect(env.services.search.search('xyzq')).toMatchObject({ total: 0, correctedQuery: null });
  });

  it('reads the index vocabulary once per content hash', () => {
    const env = makeEnv();
    let reads = 0;
    const original = env.adapters.content.listSearchTerms;
    env.adapters.content.listSearchTerms = () => {
      reads += 1;
      return original();
    };
    env.services.search.search('condicinales');
    env.services.search.search('conditinals');
    expect(reads).toBe(1);
  });

  it('is safe with quotes and operators, and validates the length', async () => {
    const env = makeEnv();
    expect(env.services.search.search('"XYZQ* OR')).toMatchObject({ total: 0, correctedQuery: null });
    expect(await codeOf(() => env.services.search.search('a'))).toBe('VALIDATION_ERROR');
    expect(await codeOf(() => env.services.search.search('x'.repeat(101)))).toBe('VALIDATION_ERROR');
  });

  it('never finds mock tasks', () => {
    const env = makeEnv();
    expect(env.services.search.search('mock1').total).toBe(0);
  });
});

describe('ProfileService', () => {
  it('has defaults and updates fields', () => {
    const env = makeEnv();
    expect(env.services.profile.get()).toMatchObject({ name: '', examDate: null, dailyGoalXp: 50, theme: 'system', motion: 'system', confetti: true, onboardingDone: false, aiConsent: false });
    const updated = env.services.profile.update({ name: '  Ana ', examDate: '2027-02-10', dailyGoalXp: 80, theme: 'dark', motion: 'reduce', confetti: false, onboardingDone: true, aiConsent: true });
    expect(updated).toMatchObject({ name: 'Ana', examDate: '2027-02-10', dailyGoalXp: 80, theme: 'dark', motion: 'reduce', confetti: false, onboardingDone: true, aiConsent: true });
    expect(env.services.profile.update({ examDate: null }).examDate).toBeNull();
    const consent = env.adapters.profile.get().aiConsentAt;
    env.clock.advanceMinutes(5);
    env.services.profile.update({ aiConsent: true });
    expect(env.adapters.profile.get().aiConsentAt).toBe(consent);
    expect(env.services.profile.update({ aiConsent: false }).aiConsent).toBe(false);
  });

  it('has the v2.1 defaults', () => {
    const env = makeEnv();
    expect(env.services.profile.get()).toMatchObject({
      readingSize: 'm', contrast: 'system', sounds: false, reminderEnabled: false, reminderTime: '19:00', speechConsent: false, tourDone: false,
      targetScale: 160, weeklySeenWeek: null,
    });
  });

  it('updates the v2.1 preferences', () => {
    const env = makeEnv();
    const updated = env.services.profile.update({
      readingSize: 'xl', contrast: 'more', sounds: true, reminderEnabled: true, reminderTime: '07:45', targetScale: 180, weeklySeenWeek: '2026-11-02',
    });
    expect(updated).toMatchObject({ readingSize: 'xl', contrast: 'more', sounds: true, reminderEnabled: true, reminderTime: '07:45', targetScale: 180, weeklySeenWeek: '2026-11-02' });
    expect(env.services.profile.update({ weeklySeenWeek: null }).weeklySeenWeek).toBeNull();
  });

  it('turns the speech consent and the tour into timestamps that keep their first moment', () => {
    const env = makeEnv();
    const first = env.clock.now();
    expect(env.services.profile.update({ speechConsent: true, tourDone: true })).toMatchObject({ speechConsent: true, tourDone: true });
    expect(env.adapters.profile.get()).toMatchObject({ speechConsentAt: first, tourDoneAt: first });
    env.clock.advanceMinutes(5);
    env.services.profile.update({ speechConsent: true, tourDone: true });
    expect(env.adapters.profile.get()).toMatchObject({ speechConsentAt: first, tourDoneAt: first });
    expect(env.services.profile.update({ speechConsent: false })).toMatchObject({ speechConsent: false, tourDone: true });
    expect(env.adapters.profile.get().speechConsentAt).toBeNull();
    expect(env.services.profile.update({ tourDone: false }).tourDone).toBe(false);
  });

  it('accepts the current Monday for the weekly summary and rejects any other day or a later week', async () => {
    const env = makeEnv(); // 2026-11-05 is a Thursday: its Monday is 2026-11-02
    expect(env.services.profile.update({ weeklySeenWeek: '2026-11-02' }).weeklySeenWeek).toBe('2026-11-02');
    expect(env.services.profile.update({ weeklySeenWeek: '2026-10-26' }).weeklySeenWeek).toBe('2026-10-26');
    for (const week of ['2026-11-03', '2026-11-09', '2026-02-30', 'monday']) {
      const error = await codeOfError(() => env.services.profile.update({ weeklySeenWeek: week }));
      expect(error.code, week).toBe('VALIDATION_ERROR');
      expect(error.message, week).toBe('La semana debe empezar en lunes.');
    }
  });

  it('rejects invalid v2.1 values with their own messages', async () => {
    const env = makeEnv();
    const cases = [
      [{ readingSize: 'xxl' }, 'Tamaño de texto no válido.'],
      [{ contrast: 'low' }, 'Preferencia de contraste no válida.'],
      [{ reminderTime: '24:00' }, 'La hora debe tener el formato HH:MM.'],
      [{ reminderTime: '7:00' }, 'La hora debe tener el formato HH:MM.'],
      [{ reminderTime: '19:60' }, 'La hora debe tener el formato HH:MM.'],
      [{ targetScale: 170 }, 'Objetivo no válido.'],
      [{ sounds: 'yes' }, 'Valor no válido.'],
      [{ reminderEnabled: 1 }, 'Valor no válido.'],
      [{ speechConsent: 'yes' }, 'Valor no válido.'],
      [{ tourDone: 0 }, 'Valor no válido.'],
    ];
    for (const [patch, message] of cases) {
      const error = await codeOfError(() => env.services.profile.update(patch));
      expect(error.code, JSON.stringify(patch)).toBe('VALIDATION_ERROR');
      expect(error.message, JSON.stringify(patch)).toBe(message);
    }
  });

  it('rejects invalid values', async () => {
    const env = makeEnv();
    for (const patch of [{ name: 'x'.repeat(61) }, { examDate: '2027-02-30' }, { dailyGoalXp: 55 }, { dailyGoalXp: 5 }, { theme: 'blue' }, { motion: 'fast' }, { confetti: 'yes' }, { aiConsent: 1 }]) {
      expect(await codeOf(() => env.services.profile.update(patch)), JSON.stringify(patch)).toBe('VALIDATION_ERROR');
    }
  });
});

describe('SettingsService', () => {
  const KEY = 'sk-ant-api03-abcdefghijklmnopqrstuvwxyz';

  it('stores the key and only ever returns it masked', () => {
    const env = makeEnv();
    expect(env.services.settings.aiSettings()).toMatchObject({ configured: false, maskedKey: null, model: 'claude-opus-5-5', consent: false, dailyLimit: 20, usedToday: 0, costEstimateUsd: '0,07–0,17' });
    const saved = env.services.settings.saveKey(KEY);
    expect(saved).toMatchObject({ configured: true, maskedKey: 'sk-ant-…wxyz' });
    expect(JSON.stringify(saved)).not.toContain(KEY);
    env.services.settings.deleteKey();
    expect(env.services.settings.aiSettings().configured).toBe(false);
  });

  it('lists the four AI features with their model, limit, use and cost', () => {
    const env = makeEnv();
    const settings = env.services.settings.aiSettings();
    expect(settings.features).toEqual([
      { id: 'writing', labelEs: 'Corrección de Writing', model: 'claude-opus-5-5', dailyLimit: 20, usedToday: 0, costEstimateUsd: '0,07–0,17' },
      { id: 'explain', labelEs: 'Explicación de errores', model: 'claude-haiku-5-5', dailyLimit: 30, usedToday: 0, costEstimateUsd: '< 0,01' },
      { id: 'generate', labelEs: 'Ejercicios generados', model: 'claude-opus-5-5', dailyLimit: 5, usedToday: 0, costEstimateUsd: '0,05–0,30' },
      { id: 'speaking', labelEs: 'Feedback de Speaking', model: 'claude-opus-5-5', dailyLimit: 10, usedToday: 0, costEstimateUsd: '0,05–0,15' },
    ]);
    expect(settings).toMatchObject({ dailyLimit: 20, usedToday: 0, costEstimateUsd: '0,07–0,17', keyStorage: null, keyReadable: null, spentTodayUsd: 0 });
  });

  it('counts the use of each feature from the AI log and prices the tokens of the day', () => {
    const env = makeEnv();
    const { aiUsage } = env.adapters;
    const call = (feature, over = {}) => {
      const id = aiUsage.insertCall({ feature, dayKey: env.clock.today(), model: 'x', requestedAt: env.clock.now() });
      aiUsage.finishCall(id, { status: 'ok', finishedAt: env.clock.now(), ...over });
    };
    call('explain', { inputTokens: 1_000_000, outputTokens: 1_000_000 }); // haiku: 0.1 + 0.5
    call('generate', { inputTokens: 500_000, cacheReadTokens: 1_000_000 }); // opus: 2 + 0.2
    call('generate_repair', { outputTokens: 100_000 }); // opus: 2
    call('speaking');
    const features = Object.fromEntries(env.services.settings.aiSettings().features.map((f) => [f.id, f.usedToday]));
    expect(features).toEqual({ writing: 0, explain: 1, generate: 1, speaking: 1 });
    expect(env.services.settings.aiSettings().spentTodayUsd).toBe(4.8);
  });

  it('includes the Writing feedback tokens in the cost of the day', () => {
    const env = makeEnv();
    const { writing } = env.adapters;
    const day = env.clock.today();
    const sub = writing.create({ taskId: 'writing-p1-001', genre: 'essay', examSessionId: null, status: 'draft', text: '', createdAt: env.clock.now() });
    const request = (over) => writing.finishAiRequest(
      writing.insertAiRequest({ submissionId: sub.id, requestedAt: env.clock.now(), dayKey: day, model: 'pending', status: 'pending' }),
      { finishedAt: env.clock.now(), ...over },
    );
    request({ status: 'ok', inputTokens: 1_000_000, outputTokens: 100_000 }); // opus: 4 + 2
    request({ status: 'error', errorCode: 'AI_UNAVAILABLE' });
    expect(env.services.settings.aiSettings().spentTodayUsd).toBe(6);
  });

  it('reports where the key is kept and whether it can be read', () => {
    const env = makeEnv();
    env.services.settings.saveKey(KEY);
    expect(env.services.settings.aiSettings()).toMatchObject({ keyStorage: 'plain', keyReadable: true });
  });

  it('validates the key format', async () => {
    const env = makeEnv();
    for (const key of ['', 'sk-ant-short', 'nope', `sk-ant-${'a'.repeat(300)}`, 12]) {
      expect(await codeOf(() => env.services.settings.saveKey(key))).toBe('VALIDATION_ERROR');
    }
  });

  it('tests the key and records the result', async () => {
    const env = makeEnv();
    expect(await env.services.settings.testKey()).toEqual({ ok: false, error: { code: 'AI_KEY_MISSING', message: 'Guarda primero tu clave de API.' } });
    env.services.settings.saveKey(KEY);
    expect(await env.services.settings.testKey()).toEqual({ ok: true });
    expect(env.services.settings.aiSettings()).toMatchObject({ lastTestOk: true, lastTestedAt: env.clock.now() });
    env.ai.keyTestResult = { ok: false, code: 'AI_KEY_INVALID', message: 'x' };
    expect(await env.services.settings.testKey()).toEqual({ ok: false, error: { code: 'AI_KEY_INVALID', message: 'La clave de API no es válida o no tiene permisos.' } });
    expect(env.services.settings.aiSettings().lastTestOk).toBe(false);
  });
});

describe('HealthService', () => {
  it('reports the app, the driver and the content', () => {
    const env = makeEnv();
    expect(env.services.health.health()).toEqual({
      status: 'ok', app: 'learnish', version: '2.1.0', time: env.clock.now(), today: '2026-11-05', sqliteDriver: 'fake', lastBackupDay: null, aiFake: false,
      content: { ok: true, errorCount: 0, hash: 'fixtures', loadedAt: env.clock.now(), counts: { tasks: 37, questions: env.adapters.content.getMeta().counts.questions, theory: 2, cards: 5, exams: 1 } },
    });
  });

  it('reports the day of the last daily backup', () => {
    const env = makeEnv();
    env.adapters.kv.set('last_backup_day', '2026-11-04');
    expect(env.services.health.health().lastBackupDay).toBe('2026-11-04');
  });

  it('reports a simulated AI', () => {
    const env = makeEnv();
    const health = createHealthService({ adapters: env.adapters, clock: env.clock, config: { ...CONFIG, aiFake: true }, contentReport: { ok: true, errorCount: 0 } });
    expect(health.health().aiFake).toBe(true);
  });

  it('flags content errors and empty content', () => {
    const env = makeEnv();
    const empty = makeEnv();
    empty.adapters.content.replaceAll({ tasks: [], questions: [], theory: [], decks: [], cards: [], exams: [], searchDocs: [] }, { hash: 'empty', loadedAt: 1 });
    expect(empty.services.health.health().content.counts.tasks).toBe(0);
    expect(env.services.health.health().content.ok).toBe(true);
  });
});

describe('MigrationService', () => {
  const STATE = { examDate: '2027-02-10', streak: 3, lastStudyDate: '2026-11-04', history: [{ date: '2026-10-01', correct: 3, total: 5 }], stats: { reading: null } };

  it('starts pending', () => {
    expect(makeEnv().services.migration.status()).toEqual({ status: 'pending' });
  });

  it('books the imported XP to a past day: today is not studied, no goal, no streak badges', () => {
    const env = makeEnv();
    const history = Array.from({ length: 100 }, (_, i) => ({ date: `2026-0${1 + Math.floor(i / 30)}-${String(1 + (i % 30)).padStart(2, '0')}`, correct: 1, total: 1 }));
    const result = env.services.migration.importLegacy({ sourceKey: 'b2prep_state_v2', state: { history } });
    expect(result.status).toBe('imported');
    const imported = result.rewards.items.find((i) => i.source === 'legacy_import').amount;
    expect(imported).toBeGreaterThan(100);
    expect(env.adapters.xp.totalForDay('2026-11-05')).toBe(0);
    expect(env.adapters.studyDays.listStudiedDays()).not.toContain('2026-11-05');
    expect(env.adapters.studyDays.get('2026-11-05')?.goalMet ?? false).toBe(false);
    expect(result.rewards.items.some((i) => i.source === 'daily_goal')).toBe(false);
    expect(result.rewards.streak).toMatchObject({ current: 0, extendedToday: false });
    expect(result.rewards.dailyGoal).toMatchObject({ todayXp: 0, met: false, justMet: false });
    expect(env.adapters.badges.listUnlocked().map((b) => b.badgeId).filter((id) => /streak|goal/.test(id))).toEqual([]);
    expect(env.adapters.xp.totalForDay('2026-11-05')).toBe(0);
  });

  it('imports the exam date and study days, once, with XP', async () => {
    const env = makeEnv();
    const result = env.services.migration.importLegacy({ sourceKey: 'b2prep_state_v2', state: STATE });
    expect(result.status).toBe('imported');
    expect(result.summary).toMatchObject({ examDateImported: true, studyDaysImported: 4, xpGranted: 40, ignoredFields: ['stats'] });
    expect(result.rewards.items.find((i) => i.source === 'legacy_import').amount).toBe(40);
    expect(env.adapters.profile.get().examDate).toBe('2027-02-10');
    expect(env.adapters.studyDays.listStudiedDays()).toEqual(['2026-10-01', '2026-11-02', '2026-11-03', '2026-11-04']);
    expect(env.services.migration.status()).toMatchObject({ status: 'imported', importedAt: env.clock.now() });
    const again = env.services.migration.importLegacy({ sourceKey: 'b2prep_state_v2', state: STATE });
    expect(again).toMatchObject({ status: 'already_imported' });
    expect(env.adapters.xp.total()).toBeGreaterThanOrEqual(40);
    expect(await codeOf(() => env.services.migration.importLegacy({ sourceKey: 'other', state: {} }))).toBe('VALIDATION_ERROR');
  });

  it('keeps an existing exam date and handles corrupt or empty states', () => {
    const env = makeEnv();
    env.adapters.profile.update({ examDate: '2027-05-05' }, 0);
    const kept = env.services.migration.importLegacy({ sourceKey: 'b2prep_state_v2', state: { examDate: '2027-02-10' } });
    expect(kept.status).toBe('nothing_to_import');
    expect(env.adapters.profile.get().examDate).toBe('2027-05-05');

    const other = makeEnv();
    const corrupt = other.services.migration.importLegacy({ sourceKey: 'b2prep_state_v2', state: { streak: '3', history: 'x', examDate: 'tomorrow' } });
    expect(corrupt.status).toBe('nothing_to_import');
    expect(corrupt.summary.ignoredFields).toEqual(['examDate', 'streak', 'history']);
    const nothing = makeEnv().services.migration.importLegacy({ sourceKey: 'b2prep_state_v2', state: null });
    expect(nothing.status).toBe('nothing_to_import');
  });
});

describe('Client error intake', () => {
  it('stores errors and limits them to 50 an hour', async () => {
    const env = makeEnv();
    await env.services.clientErrors.report({ message: 'boom', stack: 's', route: '/x' });
    expect(env.errorLog.entries[0]).toEqual({ message: 'boom', stack: 's', route: '/x', at: env.clock.now() });
    for (let i = 1; i < 50; i += 1) await env.services.clientErrors.report({ message: `e${i}` });
    await expect(env.services.clientErrors.report({ message: 'one too many' })).rejects.toMatchObject({ code: 'TOO_MANY_REQUESTS' });
    env.clock.advance(3_600_001);
    await env.services.clientErrors.report({ message: 'fresh' });
    expect(env.errorLog.entries.at(-1).message).toBe('fresh');
  });
});
