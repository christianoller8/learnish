// A scripted stand-in for the Anthropic SDK: the adapter tests inject it, so nothing here reaches the network.
import { vi } from 'vitest';
import { AiError } from '../../src/adapters/errors.js';

export const KEY = 'sk-ant-test-0000';

/** A message the way `finalMessage()` returns it: one text block with the JSON, plus usage. */
export function textMessage(payload, over = {}) {
  return {
    model: 'claude-test-model',
    stop_reason: 'end_turn',
    content: [{ type: 'text', text: typeof payload === 'string' ? payload : JSON.stringify(payload) }],
    usage: { input_tokens: 1200, output_tokens: 400, cache_read_input_tokens: 0, cache_creation_input_tokens: 0 },
    ...over,
  };
}

/** An SDK error shaped like the real ones (duck-typed on `status`, as the adapter does). */
export function sdkError(status, message = `status ${status}`, headers) {
  return Object.assign(new Error(message), { status, ...(headers ? { headers } : {}) });
}

/**
 * `queue(...)` stores the next outcomes (a message or an Error) of `messages.stream` and, with `beta: true`,
 * of `beta.messages.stream`. `calls.plain` and `calls.beta` hold the requests that were sent.
 */
export function createFakeSdk() {
  const calls = { plain: [], beta: [], retrieve: [], clients: [] };
  const queues = { plain: [], beta: [] };
  const take = (name) => {
    if (!queues[name].length) throw new Error(`Nothing queued for ${name}`);
    const outcome = queues[name].shift();
    return { finalMessage: async () => { if (outcome instanceof Error) throw outcome; return outcome; } };
  };
  const retrieveOutcomes = new Map();
  const sdk = {
    messages: { stream: vi.fn((params) => { calls.plain.push(params); return take('plain'); }) },
    beta: { messages: { stream: vi.fn((params) => { calls.beta.push(params); return take('beta'); }) } },
    models: {
      retrieve: vi.fn(async (model) => {
        calls.retrieve.push(model);
        const outcome = retrieveOutcomes.get(model);
        if (outcome instanceof Error) throw outcome;
        return { id: model };
      }),
    },
  };
  return {
    sdk,
    calls,
    createSdkClient: vi.fn((options) => { calls.clients.push(options); return sdk; }),
    queue(outcome, { beta = false } = {}) {
      queues[beta ? 'beta' : 'plain'].push(outcome);
    },
    failModel(model, error) {
      retrieveOutcomes.set(model, error);
    },
  };
}

export { AiError };
