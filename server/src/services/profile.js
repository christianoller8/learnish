// ProfileService and SettingsService (ARCHITECTURE §7.7).
import { isValidGoal } from '../domain/daily-goal.js';
import { isValidDay } from '../domain/dates.js';
import { AI_DAILY_LIMIT, aiErrorMessage } from './writing.js';
import { invalid } from './common.js';

const THEMES = ['system', 'light', 'dark'];
const MOTIONS = ['system', 'reduce', 'full'];
const KEY_PATTERN = /^sk-ant-[A-Za-z0-9_-]{20,}$/;

export function createProfileService({ adapters, clock }) {
  const { profile } = adapters;

  const view = (row) => ({
    name: row.name,
    examDate: row.examDate,
    dailyGoalXp: row.dailyGoalXp,
    theme: row.theme,
    motion: row.motion,
    confetti: row.confetti,
    onboardingDone: row.onboardingDone,
    aiConsent: row.aiConsentAt !== null,
    createdAt: row.createdAt,
  });

  function get() {
    return view(profile.get());
  }

  function update(patch) {
    const next = {};
    if ('name' in patch) {
      if (typeof patch.name !== 'string' || patch.name.length > 60) throw invalid('El nombre admite hasta 60 caracteres.');
      next.name = patch.name.trim();
    }
    if ('examDate' in patch) {
      if (patch.examDate !== null && !isValidDay(patch.examDate)) throw invalid('La fecha del examen no es válida.');
      next.examDate = patch.examDate;
    }
    if ('dailyGoalXp' in patch) {
      if (!isValidGoal(patch.dailyGoalXp)) throw invalid('El objetivo diario va de 10 a 200 XP, de diez en diez.');
      next.dailyGoalXp = patch.dailyGoalXp;
    }
    if ('theme' in patch) {
      if (!THEMES.includes(patch.theme)) throw invalid('Tema no válido.');
      next.theme = patch.theme;
    }
    if ('motion' in patch) {
      if (!MOTIONS.includes(patch.motion)) throw invalid('Preferencia de movimiento no válida.');
      next.motion = patch.motion;
    }
    for (const key of ['confetti', 'onboardingDone']) {
      if (key in patch) {
        if (typeof patch[key] !== 'boolean') throw invalid('Valor no válido.');
        next[key] = patch[key];
      }
    }
    if ('aiConsent' in patch) {
      if (typeof patch.aiConsent !== 'boolean') throw invalid('Valor no válido.');
      const current = profile.get();
      next.aiConsentAt = patch.aiConsent ? current.aiConsentAt ?? clock.now() : null;
    }
    return view(profile.update(next, clock.now()));
  }

  return { get, update };
}

export function createSettingsService({ adapters, clock, ai, config }) {
  const { secrets, profile, writing } = adapters;

  function aiSettings() {
    const meta = secrets.getApiKeyMeta();
    return {
      configured: meta.configured,
      maskedKey: meta.configured ? `sk-ant-…${meta.last4}` : null,
      updatedAt: meta.updatedAt,
      lastTestedAt: meta.lastTestedAt,
      lastTestOk: meta.lastTestOk,
      model: config.aiModel,
      consent: profile.get().aiConsentAt !== null,
      dailyLimit: AI_DAILY_LIMIT,
      usedToday: writing.countAiRequestsForDay(clock.today()),
      costEstimateUsd: '0,07–0,17',
    };
  }

  function saveKey(apiKey) {
    if (typeof apiKey !== 'string' || apiKey.length > 300 || !KEY_PATTERN.test(apiKey)) throw invalid('La clave de API no tiene el formato esperado (sk-ant-…).');
    secrets.setApiKey(apiKey, clock.now());
    return aiSettings();
  }

  function deleteKey() {
    secrets.clearApiKey();
  }

  async function testKey() {
    const key = secrets.getApiKey();
    if (!key) return { ok: false, error: { code: 'AI_KEY_MISSING', message: 'Guarda primero tu clave de API.' } };
    const result = await ai.testKey(key);
    secrets.recordKeyTest(result.ok, clock.now());
    if (result.ok) return { ok: true };
    return { ok: false, error: { code: result.code, message: aiErrorMessage(result.code) } };
  }

  return { aiSettings, saveKey, deleteKey, testKey };
}
