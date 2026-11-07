// Routes of the AI study features (MEJORAS §2.6): explanations, generated exercises and Speaking feedback.
// Every route with effects goes through the global X-Learnish-Client and Host/Origin hooks, and declares a JSON
// Schema with `additionalProperties: false` (see `object()` in ../schemas.js).
import { contentId, intId, object, params, query } from '../schemas.js';

const GENERATION_TYPES = ['rue.p1', 'rue.p2', 'rue.p3', 'rue.p4', 'rue.p5'];
/** `rue-p2-ai-0007`: the id the generator gives, so nothing else reaches the repository. */
const generatedId = { type: 'string', pattern: '^rue-p[1-5]-ai-[0-9]{4}$', maxLength: 20 };
const transcriptEngine = { enum: ['web-speech', 'manual'] };
const transcriptLang = { enum: ['en-GB', 'en-US', 'en'] };

/** @param {import('fastify').FastifyInstance} app @param {object} services */
export function aiRoutes(app, services) {
  const { aiStudy } = services;

  // ---------------------------------------------------------------- R10 explain a mistake
  app.post('/api/practice/attempts/:attemptId/explanation', {
    schema: { params: params({ attemptId: intId }) },
  }, async (request) => aiStudy.explain(request.params.attemptId));

  // ---------------------------------------------------------------- R18 generated exercises
  app.post('/api/generated', {
    schema: {
      body: object({
        type: { enum: GENERATION_TYPES },
        difficulty: { type: 'integer', minimum: 1, maximum: 3 },
        topic: { type: 'string', maxLength: 60 },
      }, ['type']),
    },
  }, async (request, reply) => reply.code(201).send(await aiStudy.generate(request.body)));

  app.get('/api/generated', {
    schema: { querystring: query({ type: { enum: GENERATION_TYPES }, status: { enum: ['active', 'flagged'] } }) },
  }, async (request) => aiStudy.listGenerated(request.query));

  app.patch('/api/generated/:id', {
    schema: {
      params: params({ id: generatedId }),
      body: object({ status: { enum: ['active', 'flagged'] }, note: { type: 'string', maxLength: 500 } }, ['status']),
    },
  }, async (request) => aiStudy.updateGenerated(request.params.id, request.body));

  app.delete('/api/generated/:id', { schema: { params: params({ id: generatedId }) } }, async (request, reply) => {
    aiStudy.removeGenerated(request.params.id);
    return reply.code(204).send();
  });

  // ---------------------------------------------------------------- R19 Speaking transcripts and feedback
  app.put('/api/speaking/recordings/:id/transcript', {
    schema: {
      params: params({ id: intId }),
      body: object({
        text: { type: 'string', minLength: 1, maxLength: 5000 },
        lang: transcriptLang,
        engine: transcriptEngine,
        edited: { type: 'boolean', default: false },
        confidence: { type: ['number', 'null'], minimum: 0, maximum: 1, default: null },
      }, ['text', 'lang', 'engine']),
    },
  }, async (request) => aiStudy.saveTranscript(request.params.id, request.body));

  app.post('/api/speaking/feedback', {
    schema: {
      body: object({ taskId: contentId, recordingIds: { type: 'array', items: intId, minItems: 1, maxItems: 8, uniqueItems: true } }, ['taskId', 'recordingIds']),
    },
  }, async (request, reply) => reply.code(201).send(await aiStudy.requestSpeakingFeedback(request.body)));

  app.get('/api/speaking/feedback', {
    schema: { querystring: query({ taskId: contentId }, ['taskId']) },
  }, async (request) => aiStudy.listSpeakingFeedback(request.query));
}
