// Claude client for the Writing review (ARCHITECTURE §6.11).
import Ajv from 'ajv';
import { AI_MODELS, AI_TIMEOUTS_MS } from '../../config.js';
import { AiError as DefaultAiError } from '../errors.js';
import { AI_MESSAGES_ES, classifySdkError } from './map-error.js';
import { buildUserMessage, SYSTEM_PROMPT } from './prompt.js';
import { FEEDBACK_SCHEMA } from './schema.js';

const FALLBACK_BETA = 'server-side-fallback-2026-07-01';
const MAX_TOKENS = 16000;

const validateFeedback = new Ajv({ allErrors: false, strict: true }).compile(FEEDBACK_SCHEMA);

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
 * `models` and `timeouts` have one entry per feature (writing, explain, generate, speaking); Writing uses `models.writing`.
 * @param {{ models?: Record<string, string>, timeouts?: Record<string, number>,
 *   createSdkClient?: (options: { apiKey: string, timeoutMs: number }) => any,
 *   AiError?: new (code: string, options?: { retryAfterSeconds?: number, message?: string }) => Error }} [options]
 * @returns {import('../../ports/ai.js').AiFeedbackClient}
 */
export function createAnthropicClient({ models = AI_MODELS, timeouts = AI_TIMEOUTS_MS, createSdkClient = defaultCreateSdkClient, AiError = DefaultAiError } = {}) {
  const model = models.writing;
  const timeoutMs = timeouts.writing;
  // The prompts and requests of the v2.1 features (R10, R18, R19) belong to SRV-AI; until then they answer "unavailable".
  const notYet = async () => {
    throw new AiError('AI_UNAVAILABLE', { message: 'Esta función de IA todavía no está disponible.' });
  };

  const fail = (error) => {
    const { code, message, retryAfterSeconds } = classifySdkError(error);
    return new AiError(code, { message, ...(retryAfterSeconds !== undefined ? { retryAfterSeconds } : {}) });
  };

  async function ask(sdk, params) {
    const message = await sdk.beta.messages.stream(params).finalMessage();
    return message;
  }

  return {
    async reviewWriting(input, apiKey) {
      const sdk = await createSdkClient({ apiKey, timeoutMs });
      const base = {
        model,
        max_tokens: MAX_TOKENS,
        system: SYSTEM_PROMPT,
        messages: [{ role: 'user', content: buildUserMessage(input) }],
        output_config: { effort: 'high', format: { type: 'json_schema', schema: FEEDBACK_SCHEMA } },
      };
      let message;
      try {
        try {
          message = await ask(sdk, { ...base, betas: [FALLBACK_BETA], fallbacks: 'default' });
        } catch (error) {
          // An account without access to the fallback beta answers 400: try once more without it,
          // unless the 400 is about the balance (retrying would not help).
          if (error?.status !== 400 || classifySdkError(error).code === 'AI_BILLING') throw error;
          message = await ask(sdk, base);
        }
      } catch (error) {
        throw fail(error);
      }

      if (message.stop_reason === 'refusal') throw new AiError('AI_REFUSED', { message: AI_MESSAGES_ES.AI_REFUSED });
      if (message.stop_reason === 'max_tokens') throw new AiError('AI_BAD_RESPONSE', { message: AI_MESSAGES_ES.AI_BAD_RESPONSE });
      const text = message.content?.find((block) => block.type === 'text')?.text ?? '';
      let feedback;
      try {
        feedback = JSON.parse(text);
      } catch {
        throw new AiError('AI_BAD_RESPONSE', { message: AI_MESSAGES_ES.AI_BAD_RESPONSE });
      }
      if (!validateFeedback(feedback)) throw new AiError('AI_BAD_RESPONSE', { message: AI_MESSAGES_ES.AI_BAD_RESPONSE });
      return {
        feedback,
        model: message.model ?? model,
        usage: { inputTokens: message.usage?.input_tokens ?? 0, outputTokens: message.usage?.output_tokens ?? 0 },
      };
    },

    explainMistake: notYet,
    generateTask: notYet,
    reviewSpeaking: notYet,

    async testKey(apiKey) {
      try {
        const sdk = await createSdkClient({ apiKey, timeoutMs });
        await sdk.models.retrieve(model);
        return { ok: true, unavailableModels: [] };
      } catch (error) {
        const { code, message } = classifySdkError(error);
        return { ok: false, code, message };
      }
    },
  };
}
