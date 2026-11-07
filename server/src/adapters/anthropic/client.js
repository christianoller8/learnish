// Claude client: Writing review (ARCHITECTURE §6.11) and the v2.1 features (MEJORAS R10, R18, R19).
// Each method builds one request with the exact parameters its feature needs and maps every outcome to an AiError.
import Ajv from 'ajv';
import { AI_EFFORT, AI_MODELS, AI_TIMEOUTS_MS } from '../../config.js';
import { AiError as DefaultAiError } from '../errors.js';
import { EXPLAIN_SYSTEM_PROMPT, buildExplainMessage } from './explain-prompt.js';
import { AI_MESSAGES_ES, classifySdkError } from './map-error.js';
import { buildUserMessage, SYSTEM_PROMPT } from './prompt.js';
import { EXPLAIN_SCHEMA, FEEDBACK_SCHEMA } from './schema.js';

const FALLBACK_BETA = 'server-side-fallback-2026-07-01';
const MAX_TOKENS = { writing: 16000, explain: 4000 };

const ajv = new Ajv({ allErrors: false, strict: true });
const validateFeedback = ajv.compile(FEEDBACK_SCHEMA);
const validateExplanation = ajv.compile(EXPLAIN_SCHEMA);

/** System prompt as a cached block: the prefix is identical on every call, so later calls read it from the cache. */
const cachedSystem = (text) => [{ type: 'text', text, cache_control: { type: 'ephemeral' } }];

/**
 * Default SDK factory. `apiKey` is always explicit and `authToken: null` stops the SDK from picking up
 * credentials from the environment; the SDK retries 429/5xx/connection errors twice by itself.
 * @param {{ apiKey: string, timeoutMs: number }} options
 */
async function defaultCreateSdkClient({ apiKey, timeoutMs }) {
  const { default: Anthropic } = await import('@anthropic-ai/sdk');
  return new Anthropic({ apiKey, authToken: null, maxRetries: 2, timeout: timeoutMs });
}

/**
 * `models`, `timeouts` have one entry per feature (writing, explain, generate, speaking).
 * @param {{ models?: Record<string, string>, timeouts?: Record<string, number>, effort?: Record<string, string>,
 *   createSdkClient?: (options: { apiKey: string, timeoutMs: number }) => any,
 *   AiError?: new (code: string, options?: { retryAfterSeconds?: number, message?: string }) => Error }} [options]
 * @returns {import('../../ports/ai.js').AiFeedbackClient}
 */
export function createAnthropicClient({ models = AI_MODELS, timeouts = AI_TIMEOUTS_MS, effort = AI_EFFORT, createSdkClient = defaultCreateSdkClient, AiError = DefaultAiError } = {}) {
  // The prompts and requests of the generation and Speaking features arrive with their own work units.
  const notYet = async () => {
    throw new AiError('AI_UNAVAILABLE', { message: 'Esta función de IA todavía no está disponible.' });
  };

  const fail = (error) => {
    const { code, message, retryAfterSeconds } = classifySdkError(error);
    return new AiError(code, { message, ...(retryAfterSeconds !== undefined ? { retryAfterSeconds } : {}) });
  };
  const bad = (code) => new AiError(code, { message: AI_MESSAGES_ES[code] });

  /** Streams a request and returns the final message. */
  const ask = (sdk, params) => sdk.messages.stream(params).finalMessage();

  /**
   * Refusal, truncation, missing or invalid JSON all become an AiError; returns the parsed object.
   * @param {any} message
   * @param {import('ajv').ValidateFunction} validate
   */
  function readJson(message, validate) {
    if (message.stop_reason === 'refusal') throw bad('AI_REFUSED');
    if (message.stop_reason === 'max_tokens') throw bad('AI_BAD_RESPONSE');
    const text = message.content?.find((block) => block.type === 'text')?.text ?? '';
    let value;
    try {
      value = JSON.parse(text);
    } catch {
      throw bad('AI_BAD_RESPONSE');
    }
    if (!validate(value)) throw bad('AI_BAD_RESPONSE');
    return value;
  }

  const usageOf = (message) => ({
    inputTokens: message.usage?.input_tokens ?? 0,
    outputTokens: message.usage?.output_tokens ?? 0,
    cacheReadTokens: message.usage?.cache_read_input_tokens ?? 0,
    cacheWriteTokens: message.usage?.cache_creation_input_tokens ?? 0,
  });

  /** Runs `send` against a fresh SDK client and turns any SDK failure into an AiError. */
  async function withSdk(apiKey, timeoutMs, send) {
    const sdk = await createSdkClient({ apiKey, timeoutMs });
    try {
      return await send(sdk);
    } catch (error) {
      throw error instanceof AiError ? error : fail(error);
    }
  }

  return {
    async reviewWriting(input, apiKey) {
      const sdk = await createSdkClient({ apiKey, timeoutMs: timeouts.writing });
      const base = {
        model: models.writing,
        max_tokens: MAX_TOKENS.writing,
        system: SYSTEM_PROMPT,
        messages: [{ role: 'user', content: buildUserMessage(input) }],
        output_config: { effort: 'high', format: { type: 'json_schema', schema: FEEDBACK_SCHEMA } },
      };
      let message;
      try {
        try {
          message = await sdk.beta.messages.stream({ ...base, betas: [FALLBACK_BETA], fallbacks: 'default' }).finalMessage();
        } catch (error) {
          // An account without access to the fallback beta answers 400: try once more without it,
          // unless the 400 is about the balance (retrying would not help).
          if (error?.status !== 400 || classifySdkError(error).code === 'AI_BILLING') throw error;
          message = await sdk.beta.messages.stream(base).finalMessage();
        }
      } catch (error) {
        throw fail(error);
      }

      const feedback = readJson(message, validateFeedback);
      return {
        feedback,
        model: message.model ?? models.writing,
        usage: { inputTokens: message.usage?.input_tokens ?? 0, outputTokens: message.usage?.output_tokens ?? 0 },
      };
    },

    /** R10. Haiku has no server-side fallback, so this uses the plain endpoint with no betas. */
    explainMistake(input, apiKey) {
      return withSdk(apiKey, timeouts.explain, async (sdk) => {
        const message = await ask(sdk, {
          model: models.explain,
          max_tokens: MAX_TOKENS.explain,
          system: cachedSystem(EXPLAIN_SYSTEM_PROMPT),
          messages: [{ role: 'user', content: buildExplainMessage(input) }],
          output_config: { effort: effort.explain, format: { type: 'json_schema', schema: EXPLAIN_SCHEMA } },
        });
        return { explanation: readJson(message, validateExplanation), model: message.model ?? models.explain, usage: usageOf(message) };
      });
    },
    generateTask: notYet,
    reviewSpeaking: notYet,

    /**
     * Checks every distinct model of the configuration with the free `models.retrieve`. Only the Writing model
     * decides the result: another model the account cannot use is reported in `unavailableModels`.
     */
    async testKey(apiKey) {
      try {
        const sdk = await createSdkClient({ apiKey, timeoutMs: timeouts.writing });
        await sdk.models.retrieve(models.writing);
        const unavailableModels = [];
        for (const model of new Set(Object.values(models))) {
          if (model === models.writing) continue;
          try {
            await sdk.models.retrieve(model);
          } catch {
            unavailableModels.push(model);
          }
        }
        return { ok: true, unavailableModels };
      } catch (error) {
        const { code, message } = classifySdkError(error);
        return { ok: false, code, message };
      }
    },
  };
}
