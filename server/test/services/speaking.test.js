import { describe, expect, it } from 'vitest';
import { makeEnv } from './helpers.js';

const codeOf = async (fn) => {
  try {
    await fn();
  } catch (error) {
    return error.code;
  }
  return null;
};
const SCORES = { grammarVocabulary: 3, discourseManagement: 4, pronunciation: 2, interactiveCommunication: 3, globalAchievement: 3 };
const upload = (env, extra = {}) => env.services.speaking.uploadRecording({ taskId: 'speaking-p1-001', part: 1, promptIndex: 0, durationMs: 20_000, mimeType: 'audio/webm', data: Buffer.from('abc'), ...extra });

describe('SpeakingService recordings', () => {
  it('lists practice tasks with their status', async () => {
    const env = makeEnv();
    expect(env.services.speaking.tasks().items).toHaveLength(4);
    expect(env.services.speaking.tasks().items[0]).toEqual({ id: 'speaking-p1-001', part: 1, title: 'Free time', status: 'new', lastAssessedAt: null });
  });

  it('stores the audio and returns its URL; the first recording earns a badge', async () => {
    const env = makeEnv();
    const { recording, rewards } = await upload(env);
    expect(recording).toMatchObject({ taskId: 'speaking-p1-001', part: 1, mimeType: 'audio/webm', durationMs: 20_000, sizeBytes: 3, url: `/api/speaking/recordings/${recording.id}/audio` });
    expect(env.storage.files.get(`${recording.id}.webm`).toString()).toBe('abc');
    expect(rewards.badgesUnlocked.map((b) => b.id)).toContain('brave-voice');
    expect(env.services.speaking.listRecordings({ taskId: 'speaking-p1-001' }).items).toHaveLength(1);
    expect(env.services.speaking.getRecording(recording.id).fileName).toBe(`${recording.id}.webm`);
  });

  it('rejects wrong types, long recordings, big files, unknown tasks and a full disk', async () => {
    const env = makeEnv();
    expect(await codeOf(() => upload(env, { mimeType: 'audio/wav' }))).toBe('VALIDATION_ERROR');
    expect(await codeOf(() => upload(env, { durationMs: 300_001 }))).toBe('VALIDATION_ERROR');
    expect(await codeOf(() => upload(env, { data: Buffer.alloc(10 * 1024 * 1024 + 1) }))).toBe('PAYLOAD_TOO_LARGE');
    expect(await codeOf(() => upload(env, { taskId: 'rue-p2-001' }))).toBe('NOT_FOUND');
    expect(await codeOf(() => upload(env, { examSessionId: 5 }))).toBe('NOT_FOUND');
    env.adapters.speaking.totalRecordingBytes = () => 1024 * 1024 * 1024;
    expect(await codeOf(() => upload(env))).toBe('STORAGE_FULL');
  });

  it('removes the row when the file cannot be written', async () => {
    const env = makeEnv();
    env.storage.save = async () => {
      throw new Error('disk error');
    };
    await expect(upload(env)).rejects.toThrow('disk error');
    expect(env.adapters.speaking.countRecordings()).toBe(0);
  });

  it('deletes both the row and the file', async () => {
    const env = makeEnv();
    const { recording } = await upload(env);
    await env.services.speaking.deleteRecording(recording.id);
    expect(env.storage.files.size).toBe(0);
    expect(env.adapters.speaking.getRecording(recording.id)).toBeNull();
    expect(await codeOf(() => env.services.speaking.deleteRecording(recording.id))).toBe('NOT_FOUND');
    expect(await codeOf(() => env.services.speaking.getRecording(1))).toBe('NOT_FOUND');
  });
});

describe('SpeakingService assessments', () => {
  it('scores 2·(GV+DM+P+IC) + 4·GA and pays 25 XP the first time', () => {
    const env = makeEnv();
    const { assessment, rewards } = env.services.speaking.createAssessment({ taskId: 'speaking-p1-001', scores: SCORES, notes: 'ok' });
    expect(assessment).toMatchObject({ scope: 'task', taskId: 'speaking-p1-001', rawTotal: 36, isFirst: true });
    expect(rewards.items.find((i) => i.source === 'speaking_assess').amount).toBe(25);
    expect(rewards.sticker).toMatchObject({ taskId: 'speaking-p1-001', variant: 'speaking' });
    expect(env.adapters.studyDays.get('2026-11-05')).toMatchObject({ tasksCompleted: 1, minutes: 6 });
    expect(env.services.speaking.tasks().items[0].status).toBe('done');
  });

  it('later assessments of the same task are review', () => {
    const env = makeEnv();
    env.services.speaking.createAssessment({ taskId: 'speaking-p1-001', scores: SCORES });
    const { assessment, rewards } = env.services.speaking.createAssessment({ taskId: 'speaking-p1-001', scores: SCORES });
    expect(assessment.isFirst).toBe(false);
    expect(rewards.items.find((i) => i.source === 'speaking_assess').amount).toBe(10);
    expect(rewards.sticker).toBeNull();
    expect(env.adapters.speaking.listFirstAssessments()).toHaveLength(1);
    expect(env.services.speaking.listAssessments({ taskId: 'speaking-p1-001' }).items).toHaveLength(2);
  });

  it('needs exactly one of task or exam session', async () => {
    const env = makeEnv();
    expect(await codeOf(() => env.services.speaking.createAssessment({ scores: SCORES }))).toBe('VALIDATION_ERROR');
    expect(await codeOf(() => env.services.speaking.createAssessment({ taskId: 'speaking-p1-001', examSessionId: 1, scores: SCORES }))).toBe('VALIDATION_ERROR');
    expect(await codeOf(() => env.services.speaking.createAssessment({ taskId: 'nope', scores: SCORES }))).toBe('NOT_FOUND');
    expect(await codeOf(() => env.services.speaking.createAssessment({ examSessionId: 99, scores: SCORES }))).toBe('NOT_FOUND');
  });

  it('an exam assessment is always the first and gives no task XP', () => {
    const env = makeEnv();
    const { session } = env.services.exam.create({ examId: 'mock-1', allowPause: false });
    const { assessment, rewards } = env.services.speaking.createAssessment({ examSessionId: session.id, scores: SCORES });
    expect(assessment).toMatchObject({ scope: 'exam', examSessionId: session.id, isFirst: true, rawTotal: 36 });
    expect(rewards.items.some((i) => i.source === 'speaking_assess')).toBe(false);
  });
});
