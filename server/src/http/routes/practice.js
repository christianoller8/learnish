// Practice, error review and vocabulary (ARCHITECTURE §7.4 and §7.5).
import { answerItem, contentId, intId, object, params, query, questionId, response } from '../schemas.js';

export function practiceRoutes(app, services) {
  const { practice, review } = services;

  app.post('/api/practice/sessions', {
    schema: { body: object({ taskId: contentId, mode: { enum: ['practice', 'review', 'minitest'] } }, ['taskId', 'mode']) },
  }, async (request, reply) => reply.code(201).send(practice.createSession(request.body)));

  app.post('/api/practice/sessions/:id/answers', {
    schema: {
      params: params({ id: intId }),
      body: object({ answers: { type: 'array', items: answerItem, minItems: 1, maxItems: 20 } }, ['answers']),
    },
  }, async (request) => practice.submitAnswers(request.params.id, request.body.answers));

  app.post('/api/practice/sessions/:id/finish', { schema: { params: params({ id: intId }) } }, async (request) => practice.finishSession(request.params.id));

  app.post('/api/practice/attempts/:attemptId/accept', { schema: { params: params({ attemptId: intId }) } }, async (request) => practice.acceptAttempt(request.params.attemptId));

  app.post('/api/content-flags', {
    schema: {
      body: object({ taskId: contentId, questionId, response: { type: 'string', maxLength: 2000 }, note: { type: 'string', maxLength: 500 } }, ['taskId', 'note']),
    },
  }, async (request, reply) => reply.code(201).send(practice.flagContent(request.body)));

  app.get('/api/review/summary', async () => review.summary());
  app.get('/api/review/errors/queue', {
    schema: { querystring: query({ limit: { type: 'integer', minimum: 1, maximum: 50, default: 20 } }) },
  }, async (request) => review.errorQueue(request.query.limit));
  app.post('/api/review/errors/:cardId/answer', {
    schema: { params: params({ cardId: intId }), body: object({ response }, ['response']) },
  }, async (request) => review.answerError(request.params.cardId, request.body.response));

  app.get('/api/vocab/decks', async () => review.decks());
  app.get('/api/vocab/cards', { schema: { querystring: query({ deck: { type: 'string', pattern: '^[a-z0-9-]+$', maxLength: 32 } }) } }, async (request) => review.cards(request.query.deck));
  app.get('/api/vocab/queue', {
    schema: {
      querystring: query({
        deck: { type: 'string', pattern: '^[a-z0-9-]+$', maxLength: 32 },
        limit: { type: 'integer', minimum: 1, maximum: 100, default: 30 },
        newLimit: { type: 'integer', minimum: 0, maximum: 20, default: 10 },
      }),
    },
  }, async (request) => review.queue(request.query));
  app.post('/api/vocab/cards/:cardId/grade', {
    schema: {
      params: params({ cardId: { type: 'string', pattern: '^(col|pv|wf)-[0-9]{3}$' } }),
      body: object({ grade: { enum: ['again', 'hard', 'good', 'easy'] } }, ['grade']),
    },
  }, async (request) => review.gradeCard(request.params.cardId, request.body.grade));
}
