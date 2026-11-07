// Common log of AI calls and the cached explanations over SQLite (MEJORAS §2.2 tables ai_call, ai_explanation).
import { TIMEOUT_BILLED_FEATURES } from '../../../domain/ai-billing.js';

/**
 * Failed calls that still cost money: the model answered but the answer was refused or unusable, or the call timed out
 * (or expired while pending) and Anthropic may have charged it. AI_TIMEOUT is stored by the service and by
 * `expirePending` only for the features in TIMEOUT_BILLED_FEATURES.
 */
const BILLED = "(status IN ('pending','ok') OR (status = 'error' AND error_code IN ('AI_REFUSED','AI_BAD_RESPONSE','AI_TIMEOUT')))";

/**
 * @param {import('../driver.js').Db} db
 * @returns {import('../../../ports/ai-usage.js').AiUsageRepository}
 */
export function createAiUsageRepository(db) {
  return {
    insertCall(c) {
      return db.prepare(
        `INSERT INTO ai_call (feature, ref_type, ref_id, day_key, model, status, requested_at)
         VALUES (@feature, @refType, @refId, @dayKey, @model, 'pending', @requestedAt)`,
      ).run({ feature: c.feature, refType: c.refType ?? null, refId: c.refId ?? null, dayKey: c.dayKey, model: c.model, requestedAt: c.requestedAt }).lastInsertRowid;
    },

    finishCall(id, p) {
      db.prepare(
        `UPDATE ai_call SET status = @status, error_code = @errorCode, model = COALESCE(@model, model), ref_id = COALESCE(@refId, ref_id),
           input_tokens = @inputTokens, output_tokens = @outputTokens, cache_read_tokens = @cacheReadTokens, cache_write_tokens = @cacheWriteTokens,
           finished_at = @finishedAt
         WHERE id = @id`,
      ).run({
        id, status: p.status, errorCode: p.errorCode ?? null, model: p.model ?? null, refId: p.refId ?? null,
        inputTokens: p.inputTokens ?? null, outputTokens: p.outputTokens ?? null, cacheReadTokens: p.cacheReadTokens ?? null,
        cacheWriteTokens: p.cacheWriteTokens ?? null, finishedAt: p.finishedAt,
      });
    },

    countBilledForDay(feature, day) {
      return db.prepare(`SELECT COUNT(*) AS n FROM ai_call WHERE feature = @feature AND day_key = @day AND ${BILLED}`).get({ feature, day }).n;
    },

    hasPending(feature, sinceAt) {
      return db.prepare("SELECT 1 AS x FROM ai_call WHERE feature = @feature AND status = 'pending' AND requested_at >= @sinceAt LIMIT 1").get({ feature, sinceAt }) !== undefined;
    },

    expirePending({ olderThan, finishedAt }) {
      // A lost call of a feature whose timeout is billed becomes AI_TIMEOUT; any other (explain) was never charged by the service: AI_UNAVAILABLE.
      const billed = TIMEOUT_BILLED_FEATURES.map((f) => `'${f}'`).join(',');
      return db.prepare(
        `UPDATE ai_call SET status = 'error', finished_at = @finishedAt,
           error_code = CASE WHEN feature IN (${billed}) THEN 'AI_TIMEOUT' ELSE 'AI_UNAVAILABLE' END
         WHERE status = 'pending' AND requested_at < @olderThan`,
      ).run({ olderThan, finishedAt }).changes;
    },

    usageForDay(day) {
      return db.prepare(
        `SELECT feature, COUNT(*) AS calls, SUM(CASE WHEN ${BILLED} THEN 1 ELSE 0 END) AS billed,
                COALESCE(SUM(input_tokens), 0) AS input_tokens, COALESCE(SUM(output_tokens), 0) AS output_tokens,
                COALESCE(SUM(cache_read_tokens), 0) AS cache_read_tokens, COALESCE(SUM(cache_write_tokens), 0) AS cache_write_tokens
         FROM ai_call WHERE day_key = @day GROUP BY feature ORDER BY feature`,
      ).all({ day }).map((r) => ({
        feature: r.feature, calls: r.calls, billedCalls: r.billed, inputTokens: r.input_tokens, outputTokens: r.output_tokens,
        cacheReadTokens: r.cache_read_tokens, cacheWriteTokens: r.cache_write_tokens,
      }));
    },

    getExplanation(questionId, responseKey) {
      const row = db.prepare('SELECT * FROM ai_explanation WHERE question_id = @questionId AND response_key = @responseKey').get({ questionId, responseKey });
      return row ? { keyHash: row.key_hash, model: row.model, payload: JSON.parse(row.payload_json), createdAt: row.created_at } : null;
    },

    saveExplanation(e) {
      db.prepare(
        `INSERT INTO ai_explanation (question_id, response_key, key_hash, model, payload_json, created_at)
         VALUES (@questionId, @responseKey, @keyHash, @model, @payload, @createdAt)
         ON CONFLICT(question_id, response_key) DO UPDATE SET key_hash = excluded.key_hash, model = excluded.model,
           payload_json = excluded.payload_json, created_at = excluded.created_at`,
      ).run({ questionId: e.questionId, responseKey: e.responseKey, keyHash: e.keyHash, model: e.model, payload: JSON.stringify(e.payload), createdAt: e.createdAt });
    },
  };
}
