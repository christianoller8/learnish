/* global process, Buffer, URL, console */
// Minimal stand-in for the LEARNISH server: serves client/dist and a small in-memory subset of the REST
// contract (ARCHITECTURE §7). It exists so the client can be checked visually and by the foundation E2E
// while the real server (BE phase 1 + DB) is still being built. `node e2e/support/mock-server.mjs`.
// Env: PORT (default 5399), MOCK_ONBOARDING_DONE=0 to start at /welcome, MOCK_LEVEL_UP=1 to make the
// next POST /api/theory/:id/read return a level-up.
import { createReadStream, existsSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, normalize, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(fileURLToPath(new URL('../..', import.meta.url)));
const dist = join(root, 'client', 'dist');
const port = Number(process.env.PORT ?? 5399);

const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.json': 'application/json' };

const state = {
  profile: {
    name: 'Ana',
    examDate: '2027-03-13',
    dailyGoalXp: 50,
    theme: 'system',
    motion: 'system',
    confetti: true,
    onboardingDone: process.env.MOCK_ONBOARDING_DONE !== '0',
    aiConsent: false,
    createdAt: Date.now() - 86400000 * 20,
  },
  apiKey: null,
  legacyImported: false,
  levelUpNext: process.env.MOCK_LEVEL_UP === '1',
};

const levels = Array.from({ length: 20 }, (_, i) => ({ level: i + 1, title: ['Primer paso', 'Curioso', 'Constante', 'Oído fino', 'Voz segura', 'Lector ágil', 'Redactor', 'Estratega'][i % 8] ?? `Nivel ${i + 1}`, xpToReach: i * i * 60 }));

function rewards(extra = {}) {
  return {
    xpGained: 20,
    xpTotal: 3140,
    items: [{ source: 'theory_read', amount: 20, labelEs: 'Ficha leída' }],
    level: { level: 7, title: 'Redactor', xpIntoLevel: 420, xpForNextLevel: 800, progress: 0.52, leveledUp: false, previousLevel: 7 },
    badgesUnlocked: [],
    sticker: null,
    streak: { current: 13, longest: 13, extendedToday: false },
    dailyGoal: { goalXp: 50, todayXp: 35, met: false, justMet: false },
    ...extra,
  };
}

const THEORY = [
  { id: 'grammar-conditionals', kind: 'grammar', title: 'Conditionals', titleEs: 'Condicionales', summaryEs: 'Los cuatro tipos de condicional y cómo elegir el tiempo verbal.' },
  { id: 'guide-writing', kind: 'guide', title: 'Writing paper guide', titleEs: 'Guía del paper de Writing', summaryEs: 'Qué se pide en las dos partes de Writing.' },
];
const TASKS = [{ id: 'rue-p2-001', title: 'The night shift', stickerNumber: 4, component: 'use-of-english', questionCount: 8 }];

const mark = (text, q) => {
  const i = text.toLowerCase().indexOf(q.toLowerCase());
  return i === -1 ? text : `${text.slice(0, i)}⟦${text.slice(i, i + q.length)}⟧${text.slice(i + q.length)}`;
};

function search(q, limit) {
  const needle = q.toLowerCase();
  const theory = THEORY.filter((t) => `${t.title} ${t.titleEs} ${t.summaryEs}`.toLowerCase().includes(needle));
  const tasks = TASKS.filter((t) => t.title.toLowerCase().includes(needle));
  const groups = [];
  if (theory.length) groups.push({ kind: 'theory', labelEs: 'Teoría', items: theory.slice(0, limit).map((t) => ({ id: t.id, title: mark(t.titleEs, q), snippet: mark(t.summaryEs, q), route: `/theory/${t.id}`, meta: { kind: t.kind, hasMiniTest: true } })) });
  if (tasks.length) groups.push({ kind: 'task', labelEs: 'Práctica', items: tasks.map((t) => ({ id: t.id, title: mark(t.title, q), snippet: '', route: `/practice/task/${t.id}`, meta: { stickerNumber: t.stickerNumber, component: t.component, questionCount: t.questionCount } })) });
  return { query: q, total: theory.length + tasks.length, groups };
}

function aiSettings() {
  return {
    configured: Boolean(state.apiKey),
    maskedKey: state.apiKey ? `sk-ant-…${state.apiKey.slice(-4)}` : null,
    updatedAt: state.apiKey ? Date.now() : null,
    lastTestedAt: null,
    lastTestOk: null,
    model: 'claude-opus-5-5',
    consent: state.profile.aiConsent,
    dailyLimit: 20,
    usedToday: 0,
    costEstimateUsd: '0,07–0,17',
  };
}

const json = (res, status, body) => {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(body === null ? undefined : JSON.stringify(body));
};
const fail = (res, status, code, message) => json(res, status, { error: { code, message, details: {} } });

async function readBody(req) {
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  const text = Buffer.concat(chunks).toString('utf8');
  try {
    return text ? JSON.parse(text) : {};
  } catch {
    return {};
  }
}

async function api(req, res, url) {
  const path = url.pathname.replace(/^\/api/, '');
  const method = req.method;
  if (method !== 'GET' && req.headers['x-learnish-client'] !== '1') return fail(res, 403, 'CROSS_SITE_BLOCKED', 'Petición no permitida.');
  const body = method === 'GET' || method === 'DELETE' ? {} : await readBody(req);

  if (path === '/health') return json(res, 200, { status: 'ok', app: 'learnish', version: '2.0.0-mock', time: Date.now(), today: new Date().toISOString().slice(0, 10), sqliteDriver: 'mock', content: { ok: true, errorCount: 0, hash: 'mock', loadedAt: Date.now(), counts: { tasks: 1, questions: 8, theory: 2, cards: 0, exams: 1 } } });
  if (path === '/profile' && method === 'GET') return json(res, 200, state.profile);
  if (path === '/profile' && method === 'PATCH') {
    const allowed = ['name', 'examDate', 'dailyGoalXp', 'theme', 'motion', 'confetti', 'onboardingDone', 'aiConsent'];
    for (const key of Object.keys(body)) if (!allowed.includes(key)) return fail(res, 400, 'VALIDATION_ERROR', 'Campo no permitido.');
    if (body.dailyGoalXp !== undefined && (body.dailyGoalXp < 10 || body.dailyGoalXp > 200 || body.dailyGoalXp % 10)) return fail(res, 400, 'VALIDATION_ERROR', 'Elige un múltiplo de 10 entre 10 y 200 XP.');
    Object.assign(state.profile, body);
    return json(res, 200, state.profile);
  }
  if (path === '/gamification') {
    return json(res, 200, {
      xp: { total: 3140, today: 35 },
      level: { level: 7, title: 'Redactor', xpIntoLevel: 420, xpForNextLevel: 800, progress: 0.52, isMax: false },
      levels,
      badges: [],
      streak: { current: 13, longest: 21, studiedToday: true },
      dailyGoal: { goalXp: state.profile.dailyGoalXp, todayXp: 35, met: false, bonusXp: 15 },
      week: { from: '2026-11-02', to: '2026-11-08', days: [], tasksCompleted: 9, vocabReviews: 40, studyMinutes: 190 },
    });
  }
  if (path === '/album') return json(res, 200, { total: 93, obtained: 31, albumSeenAt: null, pages: [{ id: 'rue.p2', titleEs: 'Part 2', component: 'use-of-english', stickers: [{ number: 4, taskId: 'rue-p2-001', title: 'The night shift', obtainedAt: null, score: null, maxScore: 8, variant: 'component', component: 'use-of-english', isNew: false }] }], badgePage: { total: 25, obtained: 3 }, recent: [] });
  if (path === '/search') {
    const q = url.searchParams.get('q') ?? '';
    if (q.length < 2) return fail(res, 400, 'VALIDATION_ERROR', 'Escribe al menos 2 caracteres.');
    return json(res, 200, search(q, Number(url.searchParams.get('limit') ?? 20)));
  }
  if (path === '/settings/ai' && method === 'GET') return json(res, 200, aiSettings());
  if (path === '/settings/ai/key' && method === 'PUT') {
    if (!/^sk-ant-[A-Za-z0-9_-]{20,}$/.test(body.apiKey ?? '')) return fail(res, 400, 'VALIDATION_ERROR', 'La clave no tiene el formato correcto.');
    state.apiKey = body.apiKey;
    return json(res, 200, aiSettings());
  }
  if (path === '/settings/ai/key' && method === 'DELETE') {
    state.apiKey = null;
    return json(res, 204, null);
  }
  if (path === '/settings/ai/test' && method === 'POST') return json(res, 200, state.apiKey ? { ok: true } : { ok: false, error: { code: 'AI_KEY_MISSING', message: 'Primero guarda tu clave.' } });
  if (path === '/migration/legacy' && method === 'GET') return json(res, 200, state.legacyImported ? { status: 'imported', importedAt: Date.now(), summary: { examDateImported: true, studyDaysImported: 6, xpGranted: 60, notesEs: [] } } : { status: 'pending' });
  if (path === '/migration/legacy' && method === 'POST') {
    state.legacyImported = true;
    return json(res, 200, { status: 'imported', summary: { examDateImported: true, studyDaysImported: 6, xpGranted: 60, notesEs: [] }, rewards: rewards({ xpGained: 60 }) });
  }
  if (/^\/theory\/[\w-]+\/read$/.test(path) && method === 'POST') {
    const level = state.levelUpNext ? { level: 8, title: 'Estratega', xpIntoLevel: 10, xpForNextLevel: 900, progress: 0.01, leveledUp: true, previousLevel: 7 } : undefined;
    state.levelUpNext = false;
    return json(res, 200, { readAt: Date.now(), rewards: rewards(level ? { level, badgesUnlocked: [{ id: 'first-steps', name: 'Primeros pasos', descriptionEs: 'Lee tu primera ficha', icon: 'footprints', tier: 'bronze', xp: 25 }], dailyGoal: { goalXp: 50, todayXp: 55, met: true, justMet: true }, streak: { current: 14, longest: 21, extendedToday: true } } : {}) });
  }
  if (path === '/client-errors' && method === 'POST') return json(res, 204, null);
  if (path === '/plan/today') return json(res, 200, { date: new Date().toISOString().slice(0, 10), phase: 'foundation', daysToExam: 128, focusComponent: 'use-of-english', generatedAt: Date.now(), items: [] });
  return fail(res, 404, 'NOT_FOUND', 'No encontrado.');
}

function serveStatic(req, res, url) {
  let file = normalize(join(dist, decodeURIComponent(url.pathname)));
  if (!file.startsWith(dist)) return fail(res, 403, 'FORBIDDEN_HOST', 'No permitido.');
  if (!existsSync(file) || statSync(file).isDirectory()) file = join(dist, 'index.html');
  const immutable = file.includes(`${join('dist', 'assets')}`);
  res.writeHead(200, { 'Content-Type': MIME[extname(file)] ?? 'application/octet-stream', 'Cache-Control': immutable ? 'public, max-age=31536000, immutable' : 'no-cache' });
  createReadStream(file).pipe(res);
}

createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host}`);
  try {
    if (url.pathname.startsWith('/api/')) return await api(req, res, url);
    return serveStatic(req, res, url);
  } catch (error) {
    console.error(error);
    return fail(res, 500, 'INTERNAL', 'Error inesperado.');
  }
}).listen(port, '127.0.0.1', () => console.log(`LEARNISH mock server on http://127.0.0.1:${port}`));
