import { Readable } from 'node:stream';
import { AiError } from '../../src/domain/errors.js';

/** In-memory RecordingStorage. */
export function createFakeStorage() {
  const files = new Map();
  return {
    files,
    async save({ id, ext, data }) {
      const fileName = `${id}.${ext}`;
      files.set(fileName, Buffer.from(data));
      return { fileName, sizeBytes: data.length };
    },
    async stat(fileName) {
      return files.has(fileName) ? { size: files.get(fileName).length } : null;
    },
    createReadStream(fileName, range) {
      const data = files.get(fileName);
      if (!data) throw new Error(`no such file ${fileName}`);
      return Readable.from([range ? data.subarray(range.start, range.end + 1) : data]);
    },
    async remove(fileName) {
      files.delete(fileName);
    },
  };
}

/** In-memory ClientErrorLog. */
export function createFakeErrorLog() {
  const entries = [];
  return {
    entries,
    async append(entry) {
      entries.push(structuredClone(entry));
    },
  };
}

export const SAMPLE_FEEDBACK = {
  scores: {
    content: { score: 4, justificationEs: 'Trata todos los puntos.' },
    communicativeAchievement: { score: 4, justificationEs: 'Registro adecuado.' },
    organisation: { score: 3, justificationEs: 'Faltan conectores.' },
    language: { score: 4, justificationEs: 'Buen control gramatical.' },
  },
  overallEs: 'Buen texto.',
  strengthsEs: ['Ideas claras'],
  improvementsEs: ['Más conectores'],
  corrections: [],
  upgrades: [],
  taskCompletionEs: 'Cumple la tarea.',
  estimatedLevel: 'B2',
};

/** Programmable AI client: `next(...)` queues results, errors are AiError instances. */
export function createFakeAi() {
  const queue = [];
  const ai = {
    calls: [],
    testCalls: [],
    /** Queue the next outcome of reviewWriting: a feedback object or an AiError. */
    next(outcome) {
      queue.push(outcome);
      return ai;
    },
    keyTestResult: { ok: true },
    async reviewWriting(input, apiKey) {
      ai.calls.push({ input: structuredClone(input), apiKey });
      const outcome = queue.length ? queue.shift() : SAMPLE_FEEDBACK;
      if (outcome instanceof Error) throw outcome;
      return { feedback: structuredClone(outcome), model: 'claude-opus-5-5', usage: { inputTokens: 2500, outputTokens: 4000 } };
    },
    async testKey(apiKey) {
      ai.testCalls.push(apiKey);
      return ai.keyTestResult;
    },
  };
  return ai;
}

export { AiError };
