// Helpers of the AiStudyService tests: an environment with key and consent, and attempts to explain.
import { allCorrect, allWrong, makeEnv } from './helpers.js';

export const KEY = 'sk-ant-test-key-1234567890';

/** Error code a call rejects with (null when it resolves). */
export const codeOf = async (fn) => {
  try {
    await fn();
  } catch (error) {
    return error.code;
  }
  return null;
};

/** The error a call rejects with (null when it resolves). */
export const errorOf = async (fn) => {
  try {
    await fn();
  } catch (error) {
    return error;
  }
  return null;
};

/** Environment with the API key and the AI consent saved, unless told otherwise. */
export function aiEnv({ key = true, consent = true, log } = {}) {
  const env = makeEnv({ log });
  const now = env.clock.now();
  if (key) env.adapters.secrets.setApiKey(KEY, now);
  if (consent) env.adapters.profile.update({ aiConsentAt: now }, now);
  return env;
}

/** Plays a whole fixture task in practice mode; returns the results (with their attempt ids). */
export function play(env, taskId, answers) {
  const { session } = env.services.practice.createSession({ taskId, mode: 'practice' });
  const { results } = env.services.practice.submitAnswers(session.id, answers);
  return { sessionId: session.id, results };
}

/** Attempt id of question 1 of a task answered wrongly. */
export const wrongAttempt = (env, taskId = 'rue-p2-001') => play(env, taskId, allWrong(taskId)).results[0].attemptId;
/** Attempt id of question 1 of a task answered correctly. */
export const rightAttempt = (env, taskId = 'rue-p2-001') => play(env, taskId, allCorrect(taskId)).results[0].attemptId;

export const EXPLANATION = { whyWrongEs: 'No encaja aquí.', whyRightEs: 'Es la expresión fija *take part in*.', tipEs: 'Aprende la expresión entera.' };
