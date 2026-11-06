// Writing, Speaking and mock exams (ARCHITECTURE §7.8, §7.9, §7.10).
import { AUDIO_LIMIT } from '../limits.js';
import { contentId, intId, object, paperName, params, query, speakingScores, writingScores } from '../schemas.js';

export function productionRoutes(app, services) {
  const { writing, speaking, exam } = services;

  // ---------------------------------------------------------------- Writing
  app.get('/api/writing/tasks', async () => writing.tasks());
  app.post('/api/writing/submissions', {
    schema: { body: object({ taskId: contentId, examSessionId: intId }, ['taskId']) },
  }, async (request, reply) => {
    const { submission, created } = writing.createSubmission(request.body);
    return reply.code(created ? 201 : 200).send({ submission });
  });
  app.get('/api/writing/submissions', { schema: { querystring: query({ taskId: contentId }) } }, async (request) => writing.list(request.query.taskId));
  app.get('/api/writing/submissions/:id', { schema: { params: params({ id: intId }) } }, async (request) => writing.get(request.params.id));
  app.patch('/api/writing/submissions/:id', {
    schema: { params: params({ id: intId }), body: object({ text: { type: 'string', maxLength: 10_000 }, version: { type: 'integer', minimum: 1 } }, ['text', 'version']) },
  }, async (request) => writing.saveDraft(request.params.id, request.body));
  app.post('/api/writing/submissions/:id/submit', {
    schema: { params: params({ id: intId }), body: object({ version: { type: 'integer', minimum: 1 } }, ['version']) },
  }, async (request) => writing.submit(request.params.id, { version: request.body.version }));
  app.put('/api/writing/submissions/:id/self-assessment', {
    schema: { params: params({ id: intId }), body: writingScores },
  }, async (request) => writing.selfAssess(request.params.id, request.body));
  app.get('/api/writing/tasks/:taskId/model-answer', { schema: { params: params({ taskId: contentId }) } }, async (request) => writing.modelAnswer(request.params.taskId));
  app.post('/api/writing/submissions/:id/ai-feedback', { schema: { params: params({ id: intId }) } }, async (request) => writing.aiFeedback(request.params.id));

  // ---------------------------------------------------------------- Speaking
  app.get('/api/speaking/tasks', async () => speaking.tasks());
  app.post('/api/speaking/recordings', {
    bodyLimit: AUDIO_LIMIT,
    config: { audio: true },
    schema: {
      querystring: query({
        taskId: contentId,
        part: { type: 'integer', minimum: 1, maximum: 4 },
        promptIndex: { type: 'integer', minimum: 0, maximum: 50, default: 0 },
        durationMs: { type: 'integer', minimum: 0, maximum: 3_600_000 },
        examSessionId: intId,
      }, ['taskId', 'part', 'durationMs']),
    },
  }, async (request, reply) => {
    if (!Buffer.isBuffer(request.body) || request.body.length === 0) {
      return reply.code(400).send({ error: { code: 'VALIDATION_ERROR', message: 'Falta el audio.', details: {} } });
    }
    const result = await speaking.uploadRecording({ ...request.query, examSessionId: request.query.examSessionId ?? null, mimeType: request.headers['content-type'], data: request.body });
    return reply.code(201).send(result);
  });
  app.get('/api/speaking/recordings', {
    schema: { querystring: query({ taskId: contentId, examSessionId: intId }) },
  }, async (request) => speaking.listRecordings(request.query));
  app.get('/api/speaking/recordings/:id/audio', { schema: { params: params({ id: intId }) } }, async (request, reply) => {
    const { status, headers, stream } = await speaking.audio(request.params.id, request.headers.range);
    for (const [name, value] of Object.entries(headers)) reply.header(name, value);
    return reply.code(status).send(stream);
  });
  app.delete('/api/speaking/recordings/:id', { schema: { params: params({ id: intId }) } }, async (request, reply) => {
    await speaking.deleteRecording(request.params.id);
    return reply.code(204).send();
  });
  app.post('/api/speaking/assessments', {
    schema: { body: object({ taskId: contentId, examSessionId: intId, scores: speakingScores, notes: { type: 'string', maxLength: 1000 } }, ['scores']) },
  }, async (request, reply) => reply.code(201).send(speaking.createAssessment(request.body)));
  app.get('/api/speaking/assessments', {
    schema: { querystring: query({ taskId: contentId, examSessionId: intId }) },
  }, async (request) => speaking.listAssessments(request.query));

  // ---------------------------------------------------------------- Mock exams
  app.post('/api/exam-sessions', {
    schema: { body: object({ examId: contentId, allowPause: { type: 'boolean' } }, ['examId', 'allowPause']) },
  }, async (request, reply) => {
    const { session, resumed } = exam.create(request.body);
    return resumed ? reply.code(200).send({ session, resumed: true }) : reply.code(201).send({ session });
  });
  app.get('/api/exam-sessions', {
    schema: { querystring: query({ examId: contentId, status: { enum: ['in_progress', 'completed', 'abandoned'] } }) },
  }, async (request) => exam.list(request.query));
  app.get('/api/exam-sessions/:id', { schema: { params: params({ id: intId }) } }, async (request) => exam.get(request.params.id));
  app.post('/api/exam-sessions/:id/papers/:paper/start', {
    preValidation: async (request) => {
      request.body ??= {};
    },
    schema: { params: params({ id: intId, paper: paperName }), body: object({ part2TaskId: contentId }) },
  }, async (request) => exam.startPaper(request.params.id, request.params.paper, request.body ?? {}));
  app.put('/api/exam-sessions/:id/answers', {
    schema: {
      params: params({ id: intId }),
      body: object({
        answers: {
          type: 'array',
          minItems: 1,
          maxItems: 60,
          items: object({ questionId: { type: 'string', pattern: '^[a-z0-9]+(-[a-z0-9]+)*\\.[0-9]{1,3}$', maxLength: 56 }, response: { type: 'object', additionalProperties: false, minProperties: 1, properties: { choice: { type: 'integer', minimum: -1, maximum: 50 }, text: { type: 'string', maxLength: 2000 } } } }, ['questionId', 'response']),
        },
      }, ['answers']),
    },
  }, async (request) => exam.saveAnswers(request.params.id, request.body.answers));
  app.post('/api/exam-sessions/:id/timer', {
    schema: { params: params({ id: intId }), body: object({ action: { enum: ['heartbeat', 'pause', 'resume', 'settle'] } }, ['action']) },
  }, async (request) => exam.timer(request.params.id, request.body.action));
  app.post('/api/exam-sessions/:id/papers/:paper/submit', {
    schema: { params: params({ id: intId, paper: paperName }) },
  }, async (request) => exam.submitPaper(request.params.id, request.params.paper));
  app.post('/api/exam-sessions/:id/abandon', { schema: { params: params({ id: intId }) } }, async (request) => exam.abandon(request.params.id));
  app.get('/api/exam-sessions/:id/report', { schema: { params: params({ id: intId }) } }, async (request) => exam.report(request.params.id));
}
