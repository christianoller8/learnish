// Shared by the progress, readiness and weekly tests: study through the services and play a whole mock exam.
import { makeEnv } from './helpers.js';

export { makeEnv };

export function practice(env, taskId, answers) {
  const { session } = env.services.practice.createSession({ taskId, mode: 'practice' });
  env.services.practice.submitAnswers(session.id, answers);
  return env.services.practice.finishSession(session.id);
}

/** Moves the fake clock to a local day at 10:00. */
export const at = (env, local) => env.clock.set(`${local}T10:00:00`);

export const WORDS = Array.from({ length: 150 }, (_, i) => `word${i}`).join(' ');
export const WRITING_SCORES = { content: 4, communicativeAchievement: 4, organisation: 3, language: 3 };
export const SPEAKING_SCORES = { grammarVocabulary: 3, discourseManagement: 4, pronunciation: 2, interactiveCommunication: 3, globalAchievement: 3 };
const SCORES5 = { grammarVocabulary: 5, discourseManagement: 5, pronunciation: 5, interactiveCommunication: 5, globalAchievement: 5 };
const WRITING5 = { content: 5, communicativeAchievement: 5, organisation: 5, language: 5 };

export function correctAnswers(env, taskIds) {
  return taskIds.flatMap((taskId) => env.adapters.content.listQuestions(taskId).map((q) => ({
    questionId: q.id,
    response: q.key.kind === 'choice' ? { choice: q.key.answer } : { text: q.key.answers[0] },
  })));
}
export const RUE = ['mock1-rue-p1', 'mock1-rue-p2', 'mock1-rue-p3', 'mock1-rue-p4', 'mock1-rue-p5', 'mock1-rue-p6', 'mock1-rue-p7'];
export const LISTENING = ['mock1-listening-p1', 'mock1-listening-p2', 'mock1-listening-p3', 'mock1-listening-p4'];

/** A whole mock exam with perfect answers; Writing and Speaking self-assessed unless `selfAssess` is false. */
export function completeMock(env, { selfAssess = true } = {}) {
  const { exam } = env.services;
  const session = exam.create({ examId: 'mock-1', allowPause: false }).session;
  exam.startPaper(session.id, 'rue');
  exam.saveAnswers(session.id, correctAnswers(env, RUE));
  exam.submitPaper(session.id, 'rue');
  exam.startPaper(session.id, 'writing', { part2TaskId: 'mock1-writing-p2a' });
  for (const draft of env.adapters.writing.listByExamSession(session.id)) env.services.writing.saveDraft(draft.id, { text: 'Some words to write here.', version: draft.version });
  exam.submitPaper(session.id, 'writing');
  exam.startPaper(session.id, 'listening');
  exam.saveAnswers(session.id, correctAnswers(env, LISTENING));
  exam.submitPaper(session.id, 'listening');
  exam.startPaper(session.id, 'speaking');
  exam.submitPaper(session.id, 'speaking');
  if (selfAssess) {
    for (const draft of env.adapters.writing.listByExamSession(session.id)) env.services.writing.selfAssess(draft.id, WRITING5);
    env.services.speaking.createAssessment({ examSessionId: session.id, scores: SCORES5 });
    // Opening the session settles the self-assessed papers into its overall score, as the report page does.
    exam.get(session.id);
  }
  return session.id;
}
