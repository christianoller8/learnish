// Progress, gamification, plan, profile, settings, migration and client errors (ARCHITECTURE §7.6, §7.7, §7.11).
import { day, object, query } from '../schemas.js';

export function progressRoutes(app, services) {
  const { progress, gamification, plan, profile, settings, migration, clientErrors } = services;

  app.get('/api/progress/summary', { schema: { querystring: query({ days: { type: 'integer', minimum: 1, maximum: 3650 } }) } }, async (request) => progress.summary(request.query.days));
  app.get('/api/progress/history', {
    schema: { querystring: query({ days: { type: 'integer', minimum: 1, maximum: 365, default: 30 } }) },
  }, async (request) => progress.history(request.query.days));
  // R9: progress over time. `component` of the answer strip is limited to the objective components.
  app.get('/api/progress/components', { schema: { querystring: query({ days: { type: 'integer', minimum: 1, maximum: 3650 } }) } }, async (request) => progress.componentSeries(request.query.days));
  app.get('/api/progress/answers', {
    schema: {
      querystring: query({
        component: { enum: ['reading', 'use-of-english', 'listening'] },
        days: { type: 'integer', minimum: 1, maximum: 3650 },
        limit: { type: 'integer', minimum: 1, maximum: 1000, default: 600 },
      }),
    },
  }, async (request) => progress.answerStrip(request.query));
  app.get('/api/progress/readiness', async () => progress.readiness());
  // R11: summary of a finished week (Monday of the week; the last finished one by default).
  app.get('/api/progress/weekly', { schema: { querystring: query({ week: { ...day } }) } }, async (request) => progress.weekly(request.query.week));
  // R20: weekly challenges.
  app.get('/api/challenges/week', async () => services.challenges.week());
  app.get('/api/challenges/history', {
    schema: { querystring: query({ weeks: { type: 'integer', minimum: 1, maximum: 26, default: 8 } }) },
  }, async (request) => services.challenges.history(request.query.weeks));
  app.get('/api/gamification', async () => gamification.overview());
  app.get('/api/album', async () => gamification.album());
  app.post('/api/album/seen', async () => gamification.markAlbumSeen());
  app.get('/api/xp/events', {
    schema: { querystring: query({ limit: { type: 'integer', minimum: 1, maximum: 100, default: 30 } }) },
  }, async (request) => gamification.listXpEvents(request.query.limit));
  app.get('/api/plan/today', async () => plan.today());
  app.post('/api/plan/today/regenerate', async () => plan.regenerate());

  app.get('/api/profile', async () => profile.get());
  app.patch('/api/profile', {
    schema: {
      body: object({
        name: { type: 'string', maxLength: 60 },
        examDate: { anyOf: [{ ...day }, { type: 'null' }] },
        dailyGoalXp: { type: 'integer', minimum: 10, maximum: 200 },
        theme: { enum: ['system', 'light', 'dark'] },
        motion: { enum: ['system', 'reduce', 'full'] },
        confetti: { type: 'boolean' },
        onboardingDone: { type: 'boolean' },
        aiConsent: { type: 'boolean' },
        readingSize: { enum: ['s', 'm', 'l', 'xl'] },
        contrast: { enum: ['system', 'more'] },
        sounds: { type: 'boolean' },
        reminderEnabled: { type: 'boolean' },
        reminderTime: { type: 'string', pattern: '^([01]\\d|2[0-3]):[0-5]\\d$', maxLength: 5 },
        speechConsent: { type: 'boolean' },
        tourDone: { type: 'boolean' },
        targetScale: { enum: [160, 173, 180] },
        weeklySeenWeek: { anyOf: [{ ...day }, { type: 'null' }] },
      }),
    },
  }, async (request) => profile.update(request.body));

  app.get('/api/settings/ai', async () => settings.aiSettings());
  app.put('/api/settings/ai/key', {
    schema: { body: object({ apiKey: { type: 'string', minLength: 1, maxLength: 300 } }, ['apiKey']) },
  }, async (request) => settings.saveKey(request.body.apiKey));
  app.delete('/api/settings/ai/key', async (request, reply) => {
    settings.deleteKey();
    return reply.code(204).send();
  });
  app.post('/api/settings/ai/test', async () => settings.testKey());

  app.get('/api/migration/legacy', async () => migration.status());
  app.post('/api/migration/legacy', {
    schema: { body: object({ sourceKey: { type: 'string', maxLength: 64 }, state: { type: ['object', 'null'] } }, ['sourceKey']) },
  }, async (request) => migration.importLegacy({ sourceKey: request.body.sourceKey, state: request.body.state ?? {} }));

  app.post('/api/client-errors', {
    schema: {
      body: object({ message: { type: 'string', maxLength: 2000 }, stack: { type: 'string', maxLength: 8000 }, route: { type: 'string', maxLength: 200 } }, ['message']),
    },
  }, async (request, reply) => {
    await clientErrors.report(request.body);
    return reply.code(204).send();
  });
}
