// Claude client: Writing review (ARCHITECTURE §6.11) and the v2.1 features (MEJORAS R10, R18, R19).
// Each method builds one request with the exact parameters its feature needs and maps every outcome to an AiError.
import Ajv from 'ajv';
import { AI_EFFORT, AI_MODELS, AI_TIMEOUTS_MS } from '../../config.js';
import { toGenerationSchema } from '../../content-schema/generation.js';
import { AiError as DefaultAiError } from '../errors.js';
import { EXPLAIN_SYSTEM_PROMPT, buildExplainMessage } from './explain-prompt.js';
import { GENERATE_SYSTEM_PROMPT, buildGenerateMessage } from './generate-prompt.js';
import { AI_MESSAGES_ES, classifySdkError } from './map-error.js';
import { buildUserMessage, SYSTEM_PROMPT } from './prompt.js';
import { EXPLAIN_SCHEMA, FEEDBACK_SCHEMA, SPEAKING_FEEDBACK_SCHEMA } from './schema.js';
import { SPEAKING_SYSTEM_PROMPT, buildSpeakingMessage } from './speaking-prompt.js';

const FALLBACK_BETA = 'server-side-fallback-2026-07-01';
const MAX_TOKENS = { writing: 16000, explain: 4000, generate: 32000, speaking: 16000 };
/**
 * SDK retries of the long Opus calls. Each try can take the whole timeout and `askWithFallback` may repeat it once without
 * the beta, so with the default 2 retries a generation could run 24 minutes. Generate gets none (a repeat is one click away),
 * Speaking one: the worst case (2 x 2 x 120 s) stays under the pending window of the service (10 minutes).
 */
const SDK_RETRIES = { generate: 0, speaking: 1 };
const DEFAULT_SDK_RETRIES = 2;

const ajv = new Ajv({ allErrors: false, strict: true });
const validateFeedback = ajv.compile(FEEDBACK_SCHEMA);
const validateExplanation = ajv.compile(EXPLAIN_SCHEMA);
const validateSpeaking = ajv.compile(SPEAKING_FEEDBACK_SCHEMA);
/** The content validator judges a generated draft; the adapter only needs a JSON object. */
const isPlainObject = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);

/** System prompt as a cached block: the prefix is identical on every call, so later calls read it from the cache. */
const cachedSystem = (text) => [{ type: 'text', text, cache_control: { type: 'ephemeral' } }];

/**
 * Default SDK factory. `apiKey` is always explicit and `authToken: null` stops the SDK from picking up
 * credentials from the environment; the SDK retries 429/5xx/connection errors twice by itself unless `maxRetries` says otherwise.
 * @param {{ apiKey: string, timeoutMs: number, maxRetries?: number }} options
 */
async function defaultCreateSdkClient({ apiKey, timeoutMs, maxRetries = DEFAULT_SDK_RETRIES }) {
  const { default: Anthropic } = await import('@anthropic-ai/sdk');
  return new Anthropic({ apiKey, authToken: null, maxRetries, timeout: timeoutMs });
}

/**
 * `models`, `timeouts` have one entry per feature (writing, explain, generate, speaking).
 * @param {{ models?: Record<string, string>, timeouts?: Record<string, number>, effort?: Record<string, string>,
 *   createSdkClient?: (options: { apiKey: string, timeoutMs: number, maxRetries?: number }) => any,
 *   AiError?: new (code: string, options?: { retryAfterSeconds?: number, message?: string }) => Error }} [options]
 * @returns {import('../../ports/ai.js').AiFeedbackClient}
 */
export function createAnthropicClient({ models = AI_MODELS, timeouts = AI_TIMEOUTS_MS, effort = AI_EFFORT, createSdkClient = defaultCreateSdkClient, AiError = DefaultAiError } = {}) {
  const fail = (error) => {
    const { code, message, retryAfterSeconds } = classifySdkError(error);
    const aiError = new AiError(code, { message, ...(retryAfterSeconds !== undefined ? { retryAfterSeconds } : {}) });
    // A timeout may have been charged for work already done: the service counts it against the cap of the long calls.
    if (error?.status === undefined && /Timeout|timed out/i.test(`${error?.name} ${error?.message}`)) aiError.timedOut = true;
    return aiError;
  };
  /** An unusable answer was still billed: its usage travels with the error so the service can record the tokens. */
  const bad = (code, message) => Object.assign(new AiError(code, { message: AI_MESSAGES_ES[code] }), message ? { usage: usageOf(message) } : {});

  /** Streams a request and returns the final message. */
  const ask = (sdk, params) => sdk.messages.stream(params).finalMessage();

  /**
   * Opus requests ask for the server-side fallback. An account without access to that beta answers 400: try once
   * more without it, unless the 400 is about the balance (retrying would not help).
   */
  async function askWithFallback(sdk, base) {
    try {
      return await sdk.beta.messages.stream({ ...base, betas: [FALLBACK_BETA], fallbacks: 'default' }).finalMessage();
    } catch (error) {
      if (error?.status !== 400 || classifySdkError(error).code === 'AI_BILLING') throw error;
      return sdk.beta.messages.stream(base).finalMessage();
    }
  }

  /**
   * Refusal, truncation, missing or invalid JSON all become an AiError; returns the parsed object.
   * @param {any} message
   * @param {import('ajv').ValidateFunction} validate
   */
  function readJson(message, validate) {
    if (message.stop_reason === 'refusal') throw bad('AI_REFUSED', message);
    if (message.stop_reason === 'max_tokens') throw bad('AI_BAD_RESPONSE', message);
    const text = message.content?.find((block) => block.type === 'text')?.text ?? '';
    let value;
    try {
      value = JSON.parse(text);
    } catch {
      throw bad('AI_BAD_RESPONSE', message);
    }
    if (!validate(value)) throw bad('AI_BAD_RESPONSE', message);
    return value;
  }

  const usageOf = (message) => ({
    inputTokens: message.usage?.input_tokens ?? 0,
    outputTokens: message.usage?.output_tokens ?? 0,
    cacheReadTokens: message.usage?.cache_read_input_tokens ?? 0,
    cacheWriteTokens: message.usage?.cache_creation_input_tokens ?? 0,
  });

  /** Runs `send` against a fresh SDK client and turns any SDK failure into an AiError. */
  async function withSdk(apiKey, timeoutMs, send, maxRetries) {
    const sdk = await createSdkClient({ apiKey, timeoutMs, ...(maxRetries !== undefined ? { maxRetries } : {}) });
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
        message = await askWithFallback(sdk, base);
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
    /** R18. Opus, with the server-side fallback; the schema is the content schema of the type. */
    async generateTask(input, apiKey) {
      const schema = toGenerationSchema(input.type);
      return withSdk(apiKey, timeouts.generate, async (sdk) => {
        const message = await askWithFallback(sdk, {
          model: models.generate,
          max_tokens: MAX_TOKENS.generate,
          system: cachedSystem(GENERATE_SYSTEM_PROMPT),
          messages: [{ role: 'user', content: buildGenerateMessage(input) }],
          output_config: { effort: effort.generate, format: { type: 'json_schema', schema } },
        });
        return { draft: readJson(message, isPlainObject), model: message.model ?? models.generate, usage: usageOf(message) };
      }, SDK_RETRIES.generate);
    },
    /** R19. Opus with the server-side fallback; pronunciation is not part of the schema. */
    reviewSpeaking(input, apiKey) {
      return withSdk(apiKey, timeouts.speaking, async (sdk) => {
        const message = await askWithFallback(sdk, {
          model: models.speaking,
          max_tokens: MAX_TOKENS.speaking,
          system: cachedSystem(SPEAKING_SYSTEM_PROMPT),
          messages: [{ role: 'user', content: buildSpeakingMessage(input) }],
          output_config: { effort: effort.speaking, format: { type: 'json_schema', schema: SPEAKING_FEEDBACK_SCHEMA } },
        });
        return { feedback: readJson(message, validateSpeaking), model: message.model ?? models.speaking, usage: usageOf(message) };
      }, SDK_RETRIES.speaking);
    },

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
