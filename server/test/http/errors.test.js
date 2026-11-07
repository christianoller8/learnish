import { describe, expect, it } from 'vitest';
import { errorBody, statusForCode } from '../../src/http/errors.js';
import { aiRoutes } from '../../src/http/routes/ai.js';
import { makeApp } from './helpers.js';

describe('error codes of the v2.1 contract (MEJORAS §2.6)', () => {
  it.each(['NOT_WRONG', 'SPEECH_CONSENT_REQUIRED', 'TRANSCRIPT_MISSING', 'TRANSCRIPT_TOO_SHORT'])('%s is a 409', (code) => {
    expect(statusForCode(code)).toBe(409);
    expect(errorBody(code, 'x')).toEqual({ error: { code, message: 'x', details: {} } });
  });

  it('keeps the statuses the AI errors already had', () => {
    expect(statusForCode('AI_IN_PROGRESS')).toBe(409);
    expect(statusForCode('AI_DAILY_LIMIT')).toBe(429);
    expect(statusForCode('AI_BAD_RESPONSE')).toBe(502);
  });

  it('turns a DomainError with a new code into its envelope', async () => {
    const { app, call } = await makeApp();
    app.post('/api/probe-not-wrong', async () => {
      const { DomainError } = await import('../../src/domain/errors.js');
      throw new DomainError('NOT_WRONG', 'Esta respuesta ya tiene la nota completa.');
    });
    const response = await call('POST', '/api/probe-not-wrong', { payload: {} });
    expect(response.statusCode).toBe(409);
    expect(response.json().error).toMatchObject({ code: 'NOT_WRONG', message: 'Esta respuesta ya tiene la nota completa.' });
  });
});

describe('aiRoutes', () => {
  it('registers the routes of the AI study features, each with a schema', () => {
    const registered = [];
    const app = new Proxy({}, { get: (_, method) => (url, options) => registered.push({ method, url, schema: options.schema }) });
    aiRoutes(app, { aiStudy: {} });
    expect(registered.map(({ method, url }) => `${method} ${url}`)).toEqual([
      'post /api/practice/attempts/:attemptId/explanation',
      'post /api/generated',
      'get /api/generated',
      'patch /api/generated/:id',
      'delete /api/generated/:id',
      'put /api/speaking/recordings/:id/transcript',
      'post /api/speaking/feedback',
      'get /api/speaking/feedback',
    ]);
    for (const { schema, url } of registered) {
      expect(schema, url).toBeDefined();
      for (const part of ['body', 'querystring', 'params']) if (schema[part]) expect(schema[part].additionalProperties, `${url} ${part}`).toBe(false);
    }
  });
});
