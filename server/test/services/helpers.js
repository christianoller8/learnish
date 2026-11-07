import { createServices } from '../../src/services/index.js';
import { createFakeAdapters } from '../fakes/index.js';

export const CONFIG = { aiModel: 'claude-opus-5-5', version: '2.1.0', sqliteDriver: 'fake', aiFake: false };

/** A fresh environment: fake adapters with the fixtures, a clock and every service. */
export function makeEnv({ clock, log } = {}) {
  const fake = createFakeAdapters(clock ? { clock } : undefined);
  const services = createServices({
    adapters: fake.adapters,
    clock: fake.clock,
    storage: fake.storage,
    errorLog: fake.errorLog,
    ai: fake.ai,
    config: CONFIG,
    contentReport: { ok: true, errorCount: 0 },
    ...(log ? { log } : {}),
  });
  return { ...fake, services };
}

const P1_ANSWER = 0;
export const ANSWERS = {
  'rue-p1-001': Array.from({ length: 8 }, () => ({ choice: P1_ANSWER })),
  'rue-p2-001': ['to', 'since', 'how', 'that', 'any', 'for', 'despite', 'whose'].map((text) => ({ text })),
};

/** Answers for every question of a fixture task, all correct. */
export function allCorrect(taskId) {
  return ANSWERS[taskId].map((response, i) => ({ questionId: `${taskId}.${i + 1}`, response }));
}

/** Answers for every question of a fixture task, all wrong. */
export function allWrong(taskId) {
  return ANSWERS[taskId].map((response, i) => ({
    questionId: `${taskId}.${i + 1}`,
    response: 'choice' in response ? { choice: 3 } : { text: 'zzz' },
  }));
}
