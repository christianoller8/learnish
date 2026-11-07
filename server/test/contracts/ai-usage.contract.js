import { describe, expect, it } from 'vitest';
import { contractSuite, day } from './support.js';

const call = (over = {}) => ({ feature: 'explain', dayKey: day(1), model: 'claude-haiku-5-5', requestedAt: 1000, ...over });

/** Contract of AiUsageRepository (adapters.aiUsage). */
export function runAiUsageContract(label, makeAdapters) {
  contractSuite(`AiUsageRepository contract: ${label}`, makeAdapters, (use) => {
    describe('calls', () => {
      it('starts a call as pending and returns increasing ids', () => {
        const { aiUsage } = use().adapters;
        const a = aiUsage.insertCall(call({ refType: 'attempt', refId: '5' }));
        const b = aiUsage.insertCall(call());
        expect(a).toBeGreaterThan(0);
        expect(b).toBeGreaterThan(a);
        expect(aiUsage.hasPending('explain', 0)).toBe(true);
      });

      it('refuses an unknown feature', () => {
        const { aiUsage } = use().adapters;
        expect(() => aiUsage.insertCall(call({ feature: 'chat' }))).toThrow();
      });

      it('finishes a call with its token counts', () => {
        const { aiUsage } = use().adapters;
        const id = aiUsage.insertCall(call());
        aiUsage.finishCall(id, { status: 'ok', inputTokens: 100, outputTokens: 40, cacheReadTokens: 20, cacheWriteTokens: 5, finishedAt: 2000 });
        expect(aiUsage.hasPending('explain', 0)).toBe(false);
        expect(aiUsage.usageForDay(day(1))).toEqual([
          { feature: 'explain', calls: 1, billedCalls: 1, inputTokens: 100, outputTokens: 40, cacheReadTokens: 20, cacheWriteTokens: 5 },
        ]);
      });

      it('lets a finished call change its model and reference', () => {
        const { aiUsage } = use().adapters;
        const id = aiUsage.insertCall(call({ feature: 'generate', model: 'claude-opus-5-5' }));
        aiUsage.finishCall(id, { status: 'ok', model: 'claude-opus-4-8', refId: 'rue-p2-ai-0001', finishedAt: 2000 });
        expect(aiUsage.usageForDay(day(1))[0]).toMatchObject({ feature: 'generate', calls: 1, inputTokens: 0 });
      });

      it('rejects a status other than ok or error', () => {
        const { aiUsage } = use().adapters;
        const id = aiUsage.insertCall(call());
        expect(() => aiUsage.finishCall(id, { status: 'weird', finishedAt: 2 })).toThrow();
      });
    });

    describe('billing', () => {
      it('bills pending and ok calls, and only the refused or malformed errors', () => {
        const { aiUsage } = use().adapters;
        aiUsage.insertCall(call()); // pending
        aiUsage.finishCall(aiUsage.insertCall(call()), { status: 'ok', finishedAt: 2 });
        aiUsage.finishCall(aiUsage.insertCall(call()), { status: 'error', errorCode: 'AI_REFUSED', finishedAt: 2 });
        aiUsage.finishCall(aiUsage.insertCall(call()), { status: 'error', errorCode: 'AI_BAD_RESPONSE', finishedAt: 2 });
        aiUsage.finishCall(aiUsage.insertCall(call()), { status: 'error', errorCode: 'AI_UNAVAILABLE', finishedAt: 2 });
        aiUsage.finishCall(aiUsage.insertCall(call()), { status: 'error', errorCode: 'AI_RATE_LIMITED', finishedAt: 2 });
        expect(aiUsage.countBilledForDay('explain', day(1))).toBe(4);
        expect(aiUsage.usageForDay(day(1))[0]).toMatchObject({ calls: 6, billedCalls: 4 });
      });

      it('counts per feature and per day', () => {
        const { aiUsage } = use().adapters;
        aiUsage.insertCall(call());
        aiUsage.insertCall(call({ dayKey: day(2) }));
        aiUsage.insertCall(call({ feature: 'generate_repair', model: 'claude-opus-5-5' }));
        expect(aiUsage.countBilledForDay('explain', day(1))).toBe(1);
        expect(aiUsage.countBilledForDay('explain', day(2))).toBe(1);
        expect(aiUsage.countBilledForDay('generate', day(1))).toBe(0);
        expect(aiUsage.countBilledForDay('generate_repair', day(1))).toBe(1);
      });

      it('summarises a day per feature, ordered by feature name', () => {
        const { aiUsage } = use().adapters;
        aiUsage.finishCall(aiUsage.insertCall(call({ feature: 'speaking', model: 'claude-opus-5-5' })), { status: 'ok', inputTokens: 10, outputTokens: 5, finishedAt: 2 });
        aiUsage.finishCall(aiUsage.insertCall(call()), { status: 'ok', inputTokens: 1, outputTokens: 2, cacheReadTokens: 3, cacheWriteTokens: 4, finishedAt: 2 });
        aiUsage.finishCall(aiUsage.insertCall(call()), { status: 'ok', inputTokens: 1, outputTokens: 2, finishedAt: 2 });
        expect(aiUsage.usageForDay(day(1))).toEqual([
          { feature: 'explain', calls: 2, billedCalls: 2, inputTokens: 2, outputTokens: 4, cacheReadTokens: 3, cacheWriteTokens: 4 },
          { feature: 'speaking', calls: 1, billedCalls: 1, inputTokens: 10, outputTokens: 5, cacheReadTokens: 0, cacheWriteTokens: 0 },
        ]);
        expect(aiUsage.usageForDay(day(9))).toEqual([]);
      });
    });

    describe('pending calls', () => {
      it('only sees pending calls of that feature requested since the given time', () => {
        const { aiUsage } = use().adapters;
        aiUsage.insertCall(call({ feature: 'generate', model: 'claude-opus-5-5', requestedAt: 1000 }));
        expect(aiUsage.hasPending('generate', 1000)).toBe(true);
        expect(aiUsage.hasPending('generate', 1001)).toBe(false);
        expect(aiUsage.hasPending('explain', 0)).toBe(false);
      });

      it('expires old pending calls without touching finished or newer ones', () => {
        const { aiUsage } = use().adapters;
        aiUsage.insertCall(call({ feature: 'generate', model: 'claude-opus-5-5', requestedAt: 100 }));
        aiUsage.insertCall(call({ feature: 'generate', model: 'claude-opus-5-5', requestedAt: 200 }));
        aiUsage.finishCall(aiUsage.insertCall(call({ feature: 'generate', model: 'claude-opus-5-5', requestedAt: 50 })), { status: 'ok', finishedAt: 60 });
        expect(aiUsage.expirePending({ olderThan: 150, finishedAt: 500 })).toBe(1);
        expect(aiUsage.hasPending('generate', 0)).toBe(true); // the one at 200
        expect(aiUsage.expirePending({ olderThan: Number.MAX_SAFE_INTEGER, finishedAt: 600 })).toBe(1);
        expect(aiUsage.hasPending('generate', 0)).toBe(false);
        // an expired generate may have been charged, so it still counts against the cap, like the finished one
        expect(aiUsage.countBilledForDay('generate', day(1))).toBe(3);
      });

      it('expires a lost call as billed AI_TIMEOUT only for the features whose timeout is billed', () => {
        const { aiUsage } = use().adapters;
        const models = { explain: 'claude-haiku-5-5', generate: 'claude-opus-5-5', generate_repair: 'claude-opus-5-5', speaking: 'claude-opus-5-5' };
        for (const [feature, model] of Object.entries(models)) aiUsage.insertCall(call({ feature, model }));
        expect(aiUsage.expirePending({ olderThan: Number.MAX_SAFE_INTEGER, finishedAt: 2000 })).toBe(4);
        expect(aiUsage.countBilledForDay('explain', day(1))).toBe(0); // AI_UNAVAILABLE: never charged by the service
        for (const feature of ['generate', 'generate_repair', 'speaking']) expect(aiUsage.countBilledForDay(feature, day(1))).toBe(1);
      });
    });

    describe('explanations', () => {
      const explanation = (over = {}) => ({
        questionId: 'rue-p1-001.1', responseKey: 'choice:2', keyHash: 'abcdef0123456789', model: 'claude-haiku-5-5',
        payload: { whyWrongEs: 'a', whyRightEs: 'b', tipEs: 'c' }, createdAt: 100, ...over,
      });

      it('returns null when nothing is cached', () => {
        expect(use().adapters.aiUsage.getExplanation('rue-p1-001.1', 'choice:2')).toBeNull();
      });

      it('saves and reads back an explanation', () => {
        const { aiUsage } = use().adapters;
        aiUsage.saveExplanation(explanation());
        expect(aiUsage.getExplanation('rue-p1-001.1', 'choice:2')).toEqual({
          keyHash: 'abcdef0123456789', model: 'claude-haiku-5-5', payload: { whyWrongEs: 'a', whyRightEs: 'b', tipEs: 'c' }, createdAt: 100,
        });
        expect(aiUsage.getExplanation('rue-p1-001.1', 'choice:1')).toBeNull();
      });

      it('replaces an existing explanation (upsert)', () => {
        const { aiUsage } = use().adapters;
        aiUsage.saveExplanation(explanation());
        aiUsage.saveExplanation(explanation({ keyHash: '0000000000000000', payload: { whyWrongEs: 'x', whyRightEs: 'y', tipEs: 'z' }, createdAt: 300 }));
        expect(aiUsage.getExplanation('rue-p1-001.1', 'choice:2')).toMatchObject({ keyHash: '0000000000000000', createdAt: 300, payload: { whyWrongEs: 'x', whyRightEs: 'y', tipEs: 'z' } });
      });

      it('keeps text answers apart by their normalised key', () => {
        const { aiUsage } = use().adapters;
        aiUsage.saveExplanation(explanation({ responseKey: 'text:whilst' }));
        expect(aiUsage.getExplanation('rue-p1-001.1', 'text:whilst')).not.toBeNull();
        expect(aiUsage.getExplanation('rue-p1-001.1', 'text:while')).toBeNull();
      });
    });
  });
}
