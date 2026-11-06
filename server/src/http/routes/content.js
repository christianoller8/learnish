// Health, catalogue, tasks, theory, exams and search (ARCHITECTURE §7.3).
import { contentId, params, query } from '../schemas.js';

export function contentRoutes(app, services) {
  const { content, exam, search } = services;

  app.get('/api/health', async () => services.health.health());
  app.get('/api/catalog', async () => content.catalog());

  app.get('/api/tasks', {
    schema: {
      querystring: query({
        type: { type: 'string', pattern: '^(drill|(rue|writing|listening|speaking)\\.p[1-7])$' },
        paper: { enum: ['rue', 'writing', 'listening', 'speaking'] },
        pool: { enum: ['practice', 'mock', 'minitest'] },
      }),
    },
  }, async (request) => content.listTasks(request.query));
  app.get('/api/tasks/:id', { schema: { params: params({ id: contentId }) } }, async (request) => content.getTask(request.params.id));

  app.get('/api/theory', async () => content.listTheory());
  app.get('/api/theory/:id', { schema: { params: params({ id: contentId }) } }, async (request) => content.getTheory(request.params.id));
  app.post('/api/theory/:id/read', { schema: { params: params({ id: contentId }) } }, async (request) => content.markTheoryRead(request.params.id));

  app.get('/api/exams', async () => exam.listExams());
  app.get('/api/exams/:id', { schema: { params: params({ id: contentId }) } }, async (request) => exam.getExam(request.params.id));

  app.get('/api/search', {
    schema: {
      querystring: query({ q: { type: 'string', minLength: 2, maxLength: 100 }, limit: { type: 'integer', minimum: 1, maximum: 50, default: 20 } }, ['q']),
    },
  }, async (request) => search.search(request.query.q, request.query.limit));
}
