import { Readable } from 'node:stream';
import { AiError } from '../../src/domain/errors.js';
import { SAMPLE_FEEDBACK as SIMULATED_FEEDBACK } from '../../src/adapters/anthropic/fake.js';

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

export const SAMPLE_FEEDBACK = structuredClone(SIMULATED_FEEDBACK);

const ZERO_USAGE = { inputTokens: 0, outputTokens: 0, cacheReadTokens: 0, cacheWriteTokens: 0 };

/**
 * Programmable AI client: `next(...)`, `nextExplain(...)`, `nextGenerate(...)` and `nextSpeaking(...)` queue results
 * for their feature; errors are AiError instances. Writing falls back to a sample feedback when nothing is queued;
 * the three v2.1 features have no default and answer AI_UNAVAILABLE, so a test must say what Claude returns.
 */
export function createFakeAi() {
  const queue = [];
  const queues = { explain: [], generate: [], speaking: [] };
  const queueFor = (feature, outcome) => {
    queues[feature].push(outcome);
    return ai;
  };
  /** Takes the next queued outcome of a v2.1 feature; `make` turns a plain payload into the port's result. */
  const take = (feature, make) => {
    if (!queues[feature].length) throw new AiError('AI_UNAVAILABLE', { message: `Nothing queued for ${feature} in the fake AI.` });
    const outcome = queues[feature].shift();
    if (outcome instanceof Error) throw outcome;
    return make(outcome);
  };
  const ai = {
    calls: [],
    testCalls: [],
    explainCalls: [],
    generateCalls: [],
    speakingCalls: [],
    /** Queue the next outcome of reviewWriting: a feedback object or an AiError. */
    next(outcome) {
      queue.push(outcome);
      return ai;
    },
    /** Queue the next explanation (an ExplanationPayload), or an AiError. */
    nextExplain: (outcome) => queueFor('explain', outcome),
    /** Queue the next generated draft (the author JSON without the fields the server fills), or an AiError. */
    nextGenerate: (outcome) => queueFor('generate', outcome),
    /** Queue the next Speaking feedback, or an AiError. */
    nextSpeaking: (outcome) => queueFor('speaking', outcome),
    keyTestResult: { ok: true, unavailableModels: [] },
    async reviewWriting(input, apiKey) {
      ai.calls.push({ input: structuredClone(input), apiKey });
      const outcome = queue.length ? queue.shift() : SAMPLE_FEEDBACK;
      if (outcome instanceof Error) throw outcome;
      return { feedback: structuredClone(outcome), model: 'claude-opus-5-5', usage: { inputTokens: 2500, outputTokens: 4000 } };
    },
    async explainMistake(input, apiKey) {
      ai.explainCalls.push({ input: structuredClone(input), apiKey });
      return take('explain', (explanation) => ({ explanation: structuredClone(explanation), model: 'claude-haiku-5-5', usage: { ...ZERO_USAGE, inputTokens: 900, outputTokens: 250 } }));
    },
    async generateTask(input, apiKey) {
      ai.generateCalls.push({ input: structuredClone(input), apiKey });
      return take('generate', (draft) => ({ draft: structuredClone(draft), model: 'claude-opus-5-5', usage: { ...ZERO_USAGE, inputTokens: 3000, outputTokens: 6000 } }));
    },
    async reviewSpeaking(input, apiKey) {
      ai.speakingCalls.push({ input: structuredClone(input), apiKey });
      return take('speaking', (feedback) => ({ feedback: structuredClone(feedback), model: 'claude-opus-5-5', usage: { ...ZERO_USAGE, inputTokens: 2000, outputTokens: 3000 } }));
    },
    async testKey(apiKey) {
      ai.testCalls.push(apiKey);
      return ai.keyTestResult;
    },
  };
  return ai;
}

export { AiError };
