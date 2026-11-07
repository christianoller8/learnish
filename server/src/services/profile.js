// ProfileService and SettingsService (ARCHITECTURE §7.7).
import { isValidGoal } from '../domain/daily-goal.js';
import { isValidDay, mondayOf } from '../domain/dates.js';
import { AI_LIMITS, AI_MODELS, AI_PRICES_USD_PER_MTOK } from '../config.js';
import { AI_DAILY_LIMIT, aiErrorMessage } from './writing.js';
import { invalid } from './common.js';

const THEMES = ['system', 'light', 'dark'];
const MOTIONS = ['system', 'reduce', 'full'];
const READING_SIZES = ['s', 'm', 'l', 'xl'];
const CONTRASTS = ['system', 'more'];
const TARGET_SCALES = [160, 173, 180];
const REMINDER_TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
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
    readingSize: row.readingSize,
    contrast: row.contrast,
    sounds: row.sounds,
    reminderEnabled: row.reminderEnabled,
    reminderTime: row.reminderTime,
    speechConsent: row.speechConsentAt !== null,
    tourDone: row.tourDoneAt !== null,
    targetScale: row.targetScale,
    weeklySeenWeek: row.weeklySeenWeek,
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
    for (const key of ['confetti', 'onboardingDone', 'sounds', 'reminderEnabled']) {
      if (key in patch) {
        if (typeof patch[key] !== 'boolean') throw invalid('Valor no válido.');
        next[key] = patch[key];
      }
    }
    if ('readingSize' in patch) {
      if (!READING_SIZES.includes(patch.readingSize)) throw invalid('Tamaño de texto no válido.');
      next.readingSize = patch.readingSize;
    }
    if ('contrast' in patch) {
      if (!CONTRASTS.includes(patch.contrast)) throw invalid('Preferencia de contraste no válida.');
      next.contrast = patch.contrast;
    }
    if ('reminderTime' in patch) {
      if (typeof patch.reminderTime !== 'string' || !REMINDER_TIME.test(patch.reminderTime)) throw invalid('La hora debe tener el formato HH:MM.');
      next.reminderTime = patch.reminderTime;
    }
    if ('targetScale' in patch) {
      if (!TARGET_SCALES.includes(patch.targetScale)) throw invalid('Objetivo no válido.');
      next.targetScale = patch.targetScale;
    }
    if ('weeklySeenWeek' in patch) {
      const week = patch.weeklySeenWeek;
      if (week !== null && (!isValidDay(week) || mondayOf(week) !== week || week > mondayOf(clock.today()))) throw invalid('La semana debe empezar en lunes.');
      next.weeklySeenWeek = week;
    }
    // Consents and the tour are booleans in the API and timestamps in the table: `true` keeps the first moment, `false` clears it.
    for (const [key, column] of [['aiConsent', 'aiConsentAt'], ['speechConsent', 'speechConsentAt'], ['tourDone', 'tourDoneAt']]) {
      if (key in patch) {
        if (typeof patch[key] !== 'boolean') throw invalid('Valor no válido.');
        next[column] = patch[key] ? profile.get()[column] ?? clock.now() : null;
      }
    }
    return view(profile.update(next, clock.now()));
  }

  return { get, update };
}

/** The AI features Settings lists, with the orientative cost of one use in US dollars (decimal comma, as shown). */
const AI_FEATURES = [
  { id: 'writing', labelEs: 'Corrección de Writing', costEstimateUsd: '0,07–0,17' },
  { id: 'explain', labelEs: 'Explicación de errores', costEstimateUsd: '< 0,01' },
  { id: 'generate', labelEs: 'Ejercicios generados', costEstimateUsd: '0,05–0,30' },
  { id: 'speaking', labelEs: 'Feedback de Speaking', costEstimateUsd: '0,05–0,15' },
];

export function createSettingsService({ adapters, clock, ai, config }) {
  const { secrets, profile, writing, aiUsage } = adapters;
  const models = config.aiModels ?? AI_MODELS;
  const limits = config.aiLimits ?? AI_LIMITS;
  const prices = config.aiPrices ?? AI_PRICES_USD_PER_MTOK;

  /**
   * Orientative spend of the day: the `ai_call` log plus Writing feedback, whose tokens live in `ai_request`. That table
   * keeps no model (it holds a placeholder) and no cache tokens, so Writing is priced at the configured writing model's
   * input and output rates.
   */
  function spentTodayUsd(day) {
    let total = 0;
    const writingPrice = prices[models.writing];
    if (writingPrice) {
      const tokens = writing.aiTokensForDay(day);
      total += (tokens.inputTokens * writingPrice.input + tokens.outputTokens * writingPrice.output) / 1_000_000;
    }
    for (const row of aiUsage.usageForDay(day)) {
      const price = prices[models[row.feature === 'generate_repair' ? 'generate' : row.feature]];
      if (!price) continue;
      total += (row.inputTokens * price.input + row.outputTokens * price.output + row.cacheReadTokens * price.cacheRead + row.cacheWriteTokens * price.cacheWrite) / 1_000_000;
    }
    return Math.round(total * 10_000) / 10_000;
  }

  function aiSettings() {
    const meta = secrets.getApiKeyMeta();
    const today = clock.today();
    return {
      configured: meta.configured,
      maskedKey: meta.configured ? `sk-ant-…${meta.last4}` : null,
      updatedAt: meta.updatedAt,
      lastTestedAt: meta.lastTestedAt,
      lastTestOk: meta.lastTestOk,
      model: config.aiModel,
      consent: profile.get().aiConsentAt !== null,
      dailyLimit: AI_DAILY_LIMIT,
      usedToday: writing.countAiRequestsForDay(today),
      costEstimateUsd: '0,07–0,17',
      features: AI_FEATURES.map(({ id, labelEs, costEstimateUsd }) => ({
        id,
        labelEs,
        model: models[id],
        dailyLimit: limits[id],
        usedToday: id === 'writing' ? writing.countAiRequestsForDay(today) : aiUsage.countBilledForDay(id, today),
        costEstimateUsd,
      })),
      keyStorage: meta.cipher,
      keyReadable: meta.readable,
      spentTodayUsd: spentTodayUsd(today),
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
