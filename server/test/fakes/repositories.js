// In-memory implementations of the synchronous ports (ARCHITECTURE §3.2). Everything lives in one
// plain `state` object so a transaction can snapshot and restore it.
import { timeoutIsBilled } from '../../src/domain/ai-billing.js';
import { DomainError } from '../../src/domain/errors.js';
import { countWords, normalize } from '../../src/domain/text.js';
import { plainCipher } from '../../src/adapters/sqlite/cipher.js';

const PRACTICE_TARGET_TYPES = ['rue.p1', 'rue.p2', 'rue.p3', 'rue.p4', 'rue.p5', 'rue.p6', 'rue.p7', 'listening.p1', 'listening.p2', 'listening.p3', 'listening.p4'];
const EXT_BY_MIME = { 'audio/webm': 'webm', 'audio/ogg': 'ogg', 'audio/mp4': 'm4a' };
const extOf = (mime) => EXT_BY_MIME[String(mime).split(';')[0].trim().toLowerCase()];

export function createState() {
  return {
    kv: {},
    contentMeta: null,
    bundle: { tasks: [], questions: [], theory: [], decks: [], cards: [], exams: [], searchDocs: [] },
    profile: null,
    secret: null,
    sessions: [],
    attempts: [],
    acceptedAnswers: [],
    theoryRead: [],
    studyDays: [],
    xp: [],
    badges: [],
    srsCards: [],
    srsReviews: [],
    plans: {},
    writing: [],
    aiRequests: [],
    recordings: [],
    aiFeedback: [],
    assessments: [],
    examSessions: [],
    examAnswers: [],
    paperResults: [],
    imports: {},
    flags: [],
    streakFreezes: [],
    challenges: [],
    aiCalls: [],
    aiExplanations: [],
    generatedTasks: [],
    generatedQuestions: [],
    nextId: {},
  };
}

const clone = (value) => structuredClone(value);
/** Monday of the week of a 'YYYY-MM-DD' day, as 'YYYY-MM-DD'. */
const mondayOf = (dayKey) => {
  const date = new Date(`${dayKey}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() - ((date.getUTCDay() + 6) % 7));
  return date.toISOString().slice(0, 10);
};
const byString = (a, b) => (a < b ? -1 : a > b ? 1 : 0);

export function createRepositories(state, clock, { cipher = plainCipher } = {}) {
  const nextId = (key) => {
    state.nextId[key] = (state.nextId[key] ?? 0) + 1;
    return state.nextId[key];
  };
  const taskById = (id) => state.bundle.tasks.find((t) => t.id === id);

  const uow = {
    transaction(fn) {
      const snapshot = clone(state);
      try {
        return fn();
      } catch (error) {
        for (const key of Object.keys(state)) delete state[key];
        Object.assign(state, snapshot);
        throw error;
      }
    },
  };

  const kv = {
    get: (key) => state.kv[key] ?? null,
    set(key, value) {
      state.kv[key] = value;
    },
  };

  const recordTitle = (doc) => {
    if (doc.kind === 'theory') return state.bundle.theory.find((t) => t.id === doc.refId)?.title ?? doc.title;
    if (doc.kind === 'task') return taskById(doc.refId)?.title ?? doc.title;
    return state.bundle.cards.find((c) => c.id === doc.refId)?.payload.front ?? doc.title;
  };
  const searchTokens = (q) => (normalize(q).match(/[a-z0-9]+/g) ?? []).slice(0, 8);
  const content = {
    replaceAll(bundle, meta) {
      for (const list of [bundle.tasks, bundle.questions, bundle.theory, bundle.decks, bundle.cards, bundle.exams]) {
        const ids = list.map((r) => r.id);
        if (new Set(ids).size !== ids.length) throw new Error('UNIQUE constraint failed: duplicate content id');
      }
      state.bundle = clone(bundle);
      state.bundle.questions = state.bundle.questions.map((q) => ({ ...q, evidence: q.evidence ?? null }));
      state.contentMeta = {
        hash: meta.hash,
        loadedAt: meta.loadedAt,
        counts: { tasks: bundle.tasks.length, questions: bundle.questions.length, theory: bundle.theory.length, decks: bundle.decks.length, cards: bundle.cards.length, exams: bundle.exams.length },
      };
    },
    getMeta: () => (state.contentMeta ? clone(state.contentMeta) : null),
    getTask: (id) => clone(taskById(id) ?? null),
    listTasks(filter = {}) {
      return clone(state.bundle.tasks
        .filter((t) => (!filter.type || t.type === filter.type) && (!filter.paper || t.paper === filter.paper) && (!filter.pool || t.pool === filter.pool) && (!filter.topicId || t.topicId === filter.topicId))
        .sort((a, b) => a.sortOrder - b.sortOrder || byString(a.id, b.id)));
    },
    getQuestion: (id) => clone(state.bundle.questions.find((q) => q.id === id) ?? null),
    listQuestions: (taskId) => clone(state.bundle.questions.filter((q) => q.taskId === taskId).sort((a, b) => a.n - b.n)),
    getTheory: (id) => clone(state.bundle.theory.find((t) => t.id === id) ?? null),
    listTheory: () => clone([...state.bundle.theory].sort((a, b) => a.sortOrder - b.sortOrder)),
    listDecks: () => clone([...state.bundle.decks].sort((a, b) => a.sortOrder - b.sortOrder)),
    listVocabCards(deck) {
      const order = new Map(state.bundle.decks.map((d) => [d.id, d.sortOrder]));
      return clone(state.bundle.cards
        .filter((c) => !deck || c.deck === deck)
        .sort((a, b) => (order.get(a.deck) ?? 0) - (order.get(b.deck) ?? 0) || a.sortOrder - b.sortOrder));
    },
    getVocabCard: (id) => clone(state.bundle.cards.find((c) => c.id === id) ?? null),
    getExam: (id) => clone(state.bundle.exams.find((e) => e.id === id) ?? null),
    listExams: () => clone([...state.bundle.exams].sort((a, b) => a.sortOrder - b.sortOrder)),
    listSearchTerms() {
      const docsByTerm = new Map();
      for (const doc of state.bundle.searchDocs) {
        const folded = `${doc.title} ${doc.body} ${doc.tags}`.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
        for (const term of new Set(folded.match(/[\p{L}\p{N}]+/gu) ?? [])) docsByTerm.set(term, (docsByTerm.get(term) ?? 0) + 1);
      }
      return [...docsByTerm].map(([term, docs]) => ({ term, docs })).sort((a, b) => byString(a.term, b.term));
    },
    search(q, { limit, kinds }) {
      const tokens = searchTokens(q);
      if (tokens.length === 0) return [];
      const hits = [];
      for (const doc of state.bundle.searchDocs) {
        if (kinds && !kinds.includes(doc.kind)) continue;
        const haystack = normalize(`${doc.title} ${doc.body} ${doc.tags}`).split(' ');
        if (!tokens.every((t) => haystack.some((word) => word.startsWith(t)))) continue;
        const bodyWords = doc.body.split(/\s+/);
        const at = bodyWords.findIndex((w) => normalize(w).startsWith(tokens[0]));
        const from = Math.max(0, at === -1 ? 0 : at - 4);
        const mark = at === -1 ? 0 : Math.min(at, 4);
        const snippet = bodyWords.slice(from, from + 12).map((w, i) => (i === mark ? `⟦${w}⟧` : w)).join(' ');
        const inTitle = tokens.filter((t) => normalize(doc.title).split(' ').some((w) => w.startsWith(t))).length;
        hits.push({ kind: doc.kind, refId: doc.refId, title: recordTitle(doc), snippet, rank: -inTitle });
      }
      return hits.sort((a, b) => a.rank - b.rank || byString(a.refId, b.refId)).slice(0, limit);
    },
  };

  const profile = {
    get() {
      state.profile ??= {
        name: '', examDate: null, dailyGoalXp: 50, theme: 'system', motion: 'system', confetti: true, albumSeenAt: null,
        onboardingDone: false, aiConsentAt: null, readingSize: 'm', contrast: 'system', sounds: false, reminderEnabled: false,
        reminderTime: '19:00', speechConsentAt: null, tourDoneAt: null, targetScale: 160, weeklySeenWeek: null, createdAt: clock.now(), updatedAt: clock.now(),
      };
      return clone(state.profile);
    },
    update(patch, at) {
      profile.get();
      const clean = Object.fromEntries(Object.entries(patch).filter(([, v]) => v !== undefined));
      if ('dailyGoalXp' in clean && !(Number.isInteger(clean.dailyGoalXp) && clean.dailyGoalXp >= 10 && clean.dailyGoalXp <= 200 && clean.dailyGoalXp % 10 === 0)) throw new Error('CHECK constraint failed: daily_goal_xp');
      if ('theme' in clean && !['system', 'light', 'dark'].includes(clean.theme)) throw new Error('CHECK constraint failed: theme');
      if ('motion' in clean && !['system', 'reduce', 'full'].includes(clean.motion)) throw new Error('CHECK constraint failed: motion');
      if ('readingSize' in clean && !['s', 'm', 'l', 'xl'].includes(clean.readingSize)) throw new Error('CHECK constraint failed: reading_size');
      if ('contrast' in clean && !['system', 'more'].includes(clean.contrast)) throw new Error('CHECK constraint failed: contrast');
      if ('reminderTime' in clean && !/^([01]\d|2[0-3]):[0-5]\d$/.test(clean.reminderTime)) throw new Error('CHECK constraint failed: reminder_time');
      if ('targetScale' in clean && ![160, 173, 180].includes(clean.targetScale)) throw new Error('CHECK constraint failed: target_scale');
      Object.assign(state.profile, clone(clean), { updatedAt: at });
      return clone(state.profile);
    },
  };

  // Same behaviour as the SQLite repository: the key is sealed with the cipher and opened once per "process".
  let secretCache = null;
  let secretFailed = null;
  const openSecret = (row) => {
    if (secretCache && secretCache.stored === row.value && secretCache.cipher === row.cipher) return secretCache.plain;
    if (secretFailed && secretFailed.stored === row.value && secretFailed.cipher === row.cipher) return null;
    let plain = null;
    if (row.cipher === 'plain') plain = row.value;
    else {
      const sealer = cipher.forName ? cipher.forName(row.cipher) : cipher.name === row.cipher ? cipher : null;
      try {
        plain = sealer ? sealer.decrypt(row.value) : null;
      } catch {
        plain = null;
      }
    }
    if (plain === null) {
      secretFailed = { stored: row.value, cipher: row.cipher }; // a failure is remembered until the row changes
      return null;
    }
    secretCache = { stored: row.value, cipher: row.cipher, plain };
    return plain;
  };
  const secrets = {
    getApiKey: () => (state.secret ? openSecret(state.secret) : null),
    setApiKey(key, at) {
      const stored = cipher.encrypt(key);
      state.secret = { value: stored, cipher: cipher.name, last4: key.slice(-4), updatedAt: at, lastTestedAt: null, lastTestOk: null };
      secretCache = { stored, cipher: cipher.name, plain: key };
      secretFailed = null;
    },
    clearApiKey() {
      state.secret = null;
      secretCache = null;
      secretFailed = null;
    },
    ensureEncrypted() {
      if (!state.secret || state.secret.cipher !== 'plain' || cipher.name === 'plain') return false;
      const plain = state.secret.value;
      Object.assign(state.secret, { value: cipher.encrypt(plain), cipher: cipher.name, last4: state.secret.last4 ?? plain.slice(-4) });
      secretCache = { stored: state.secret.value, cipher: cipher.name, plain };
      return true;
    },
    getApiKeyMeta: () => ({
      configured: Boolean(state.secret),
      last4: state.secret ? (state.secret.last4 ?? null) : null,
      updatedAt: state.secret?.updatedAt ?? null,
      lastTestedAt: state.secret?.lastTestedAt ?? null,
      lastTestOk: state.secret?.lastTestOk ?? null,
      cipher: state.secret?.cipher ?? null,
      readable: state.secret ? openSecret(state.secret) !== null : null,
    }),
    recordKeyTest(ok, at) {
      if (!state.secret) return;
      state.secret.lastTestedAt = at;
      state.secret.lastTestOk = ok;
    },
  };

  const firstAttempts = () => state.attempts.filter((a) => a.isFirstAttempt);
  const isComplete = (s) => s.finishedAt !== null && s.answeredCount >= s.questionCount && s.questionCount > 0;
  const attempts = {
    createSession(s) {
      const id = nextId('session');
      state.sessions.push({ id, ...clone(s), answeredCount: 0, score: null, maxScore: null, finishedAt: null });
      return id;
    },
    getSession: (id) => clone(state.sessions.find((s) => s.id === id) ?? null),
    latestReviewSession: () => clone([...state.sessions].reverse().find((s) => s.mode === 'review') ?? null),
    finishSession(id, s) {
      Object.assign(state.sessions.find((x) => x.id === id), { finishedAt: s.finishedAt, score: s.score, maxScore: s.maxScore, answeredCount: s.answeredCount });
    },
    hasAnyAttempt: (questionId) => state.attempts.some((a) => a.questionId === questionId),
    getSessionAttempt: (sessionId, questionId) => clone(state.attempts.find((a) => a.sessionId === sessionId && a.questionId === questionId) ?? null),
    insertAttempt(a) {
      if (a.isFirstAttempt && firstAttempts().some((x) => x.questionId === a.questionId)) {
        throw new Error('UNIQUE constraint failed: question_attempt.question_id (ux_attempt_first)');
      }
      if (state.attempts.some((x) => x.sessionId === a.sessionId && x.questionId === a.questionId)) {
        throw new Error('UNIQUE constraint failed: question_attempt.session_id, question_attempt.question_id');
      }
      const id = nextId('attempt');
      state.attempts.push({ id, ...clone(a), acceptedByUser: false });
      return id;
    },
    getAttempt: (id) => clone(state.attempts.find((a) => a.id === id) ?? null),
    listSessionAttempts: (sessionId) => clone(state.attempts.filter((a) => a.sessionId === sessionId)),
    acceptAttempt(id, score) {
      Object.assign(state.attempts.find((a) => a.id === id), { acceptedByUser: true, isCorrect: true, score });
    },
    addUserAcceptedAnswer(questionId, answerNorm, at) {
      if (!state.acceptedAnswers.some((x) => x.questionId === questionId && x.answerNorm === answerNorm)) {
        state.acceptedAnswers.push({ questionId, answerNorm, createdAt: at });
      }
    },
    listUserAcceptedAnswers: (questionId) => state.acceptedAnswers
      .filter((x) => x.questionId === questionId)
      .sort((a, b) => a.createdAt - b.createdAt || byString(a.answerNorm, b.answerNorm))
      .map((x) => x.answerNorm),
    aggregateFirstAttempts({ by, sinceDay }) {
      const groups = new Map();
      for (const a of firstAttempts()) {
        if (sinceDay && a.dayKey < sinceDay) continue;
        const key = by === 'component' ? a.component : a.taskType;
        const g = groups.get(key) ?? { key, score: 0, maxScore: 0, count: 0, fullCount: 0 };
        g.score += a.score;
        g.maxScore += a.maxScore;
        g.count += 1;
        if (a.score === a.maxScore) g.fullCount += 1;
        groups.set(key, g);
      }
      return [...groups.values()];
    },
    listFirstAttempts({ component, sinceDay, limit }) {
      return firstAttempts()
        .filter((a) => (!component || a.component === component) && (!sinceDay || a.dayKey >= sinceDay))
        .sort((a, b) => b.answeredAt - a.answeredAt || b.id - a.id)
        .slice(0, limit)
        .reverse()
        .map((a) => ({
          attemptId: a.id,
          questionId: a.questionId,
          taskId: a.taskId,
          taskTitle: taskById(a.taskId)?.title ?? null,
          n: state.bundle.questions.find((q) => q.id === a.questionId)?.n ?? (Number(a.questionId.split('.').pop()) || 0),
          component: a.component,
          isCorrect: a.score === a.maxScore,
          partial: a.score > 0 && a.score < a.maxScore,
          answeredAt: a.answeredAt,
          dayKey: a.dayKey,
        }));
    },
    firstAttemptsByWeek({ sinceDay } = {}) {
      const groups = new Map();
      for (const a of firstAttempts()) {
        if (sinceDay && a.dayKey < sinceDay) continue;
        const weekStart = mondayOf(a.dayKey);
        const key = `${weekStart}|${a.component}`;
        const g = groups.get(key) ?? { weekStart, component: a.component, score: 0, maxScore: 0, count: 0 };
        g.score += a.score;
        g.maxScore += a.maxScore;
        g.count += 1;
        groups.set(key, g);
      }
      return [...groups.values()].sort((a, b) => byString(a.weekStart, b.weekStart) || byString(a.component, b.component));
    },
    recentFirstAttempts: (limit) => firstAttempts().sort((a, b) => b.answeredAt - a.answeredAt || b.id - a.id).slice(0, limit).map((a) => ({ questionId: a.questionId, isCorrect: a.score === a.maxScore, answeredAt: a.answeredAt })),
    countFirstAttempts({ type, fullOnly } = {}) {
      return firstAttempts().filter((a) => (!type || a.taskType === type) && (!fullOnly || a.score === a.maxScore)).length;
    },
    taskProgress(taskIds) {
      return taskIds.map((taskId) => {
        const sessions = state.sessions.filter((s) => s.taskId === taskId && s.mode !== 'review');
        const complete = sessions.filter(isComplete);
        const best = complete.reduce((b, s) => (!b || s.score / s.maxScore > b.score / b.maxScore ? s : b), null);
        const times = sessions.map((s) => s.finishedAt ?? s.startedAt);
        return {
          taskId,
          sessions: sessions.length,
          completedSessions: complete.length,
          bestScore: best?.score ?? null,
          bestMax: best?.maxScore ?? null,
          lastAt: times.length ? Math.max(...times) : null,
          firstCompletedAt: complete.length ? Math.min(...complete.map((s) => s.finishedAt)) : null,
        };
      });
    },
    recentTypeAccuracy(type, limit) {
      const rows = firstAttempts().filter((a) => a.taskType === type).sort((a, b) => b.answeredAt - a.answeredAt || b.id - a.id).slice(0, limit);
      return { score: rows.reduce((t, a) => t + a.score, 0), maxScore: rows.reduce((t, a) => t + a.maxScore, 0), count: rows.length };
    },
    practiceTypeStats() {
      return PRACTICE_TARGET_TYPES.map((type) => {
        const tasks = state.bundle.tasks.filter((t) => t.type === type && t.pool === 'practice');
        const rows = firstAttempts().filter((a) => a.taskType === type);
        const seen = new Set(state.sessions.filter((s) => s.mode !== 'review' && tasks.some((t) => t.id === s.taskId)).map((s) => s.taskId));
        return {
          type,
          score: rows.reduce((t, a) => t + a.score, 0),
          maxScore: rows.reduce((t, a) => t + a.maxScore, 0),
          count: rows.length,
          unseenTasks: tasks.filter((t) => !seen.has(t.id)).length,
          totalTasks: tasks.length,
          lastDay: state.attempts.filter((a) => a.taskType === type).map((a) => a.dayKey).sort().at(-1) ?? null,
        };
      });
    },
    nextPracticeTask(type) {
      const tasks = state.bundle.tasks.filter((t) => t.type === type && t.pool === 'practice').sort((a, b) => a.sortOrder - b.sortOrder);
      if (tasks.length === 0) return null;
      const last = (id) => Math.max(0, ...state.sessions.filter((s) => s.taskId === id && s.mode !== 'review').map((s) => s.startedAt));
      const unseen = tasks.find((t) => !state.sessions.some((s) => s.taskId === t.id && s.mode !== 'review'));
      if (unseen) return unseen.id;
      return [...tasks].sort((a, b) => last(a.id) - last(b.id))[0].id;
    },
    completedTaskTypes(paper) {
      const types = new Set();
      for (const s of state.sessions.filter(isComplete)) {
        const task = taskById(s.taskId);
        if (task && task.paper === paper && task.type !== 'drill') types.add(task.type);
      }
      return [...types].sort();
    },
    countPassedMinitests(threshold) {
      return new Set(state.sessions.filter((s) => isComplete(s) && s.mode === 'minitest' && s.score / s.maxScore >= threshold).map((s) => s.taskId)).size;
    },
    topWrongTags({ sinceDay, limit }) {
      const counts = new Map();
      for (const a of firstAttempts()) {
        if (a.dayKey < sinceDay || a.score === a.maxScore) continue;
        const question = state.bundle.questions.find((q) => q.id === a.questionId);
        const tags = [...(question?.tags ?? []), ...(taskById(a.taskId)?.tags ?? [])];
        for (const tag of new Set(tags)) counts.set(tag, (counts.get(tag) ?? 0) + 1);
      }
      return [...counts].map(([tag, count]) => ({ tag, count })).sort((a, b) => b.count - a.count || byString(a.tag, b.tag)).slice(0, limit);
    },
  };

  const theory = {
    markRead(topicId, at) {
      if (state.theoryRead.some((r) => r.topicId === topicId)) return false;
      state.theoryRead.push({ topicId, readAt: at });
      return true;
    },
    listRead: () => clone([...state.theoryRead].sort((a, b) => a.readAt - b.readAt || byString(a.topicId, b.topicId))),
  };

  const dayRow = (day) => state.studyDays.find((d) => d.day === day);
  const studyDays = {
    addToDay(day, delta) {
      let row = dayRow(day);
      if (!row) {
        row = { day, xp: 0, firstScore: 0, firstMax: 0, reviewCount: 0, activityCount: 0, tasksCompleted: 0, vocabReviews: 0, minutes: 0, goalMet: false, legacy: false };
        state.studyDays.push(row);
      }
      row.xp += delta.xp ?? 0;
      row.firstScore += delta.firstScore ?? 0;
      row.firstMax += delta.firstMax ?? 0;
      row.reviewCount += delta.reviews ?? 0;
      row.activityCount += delta.activities ?? 0;
      row.tasksCompleted += delta.tasksCompleted ?? 0;
      row.vocabReviews += delta.vocabReviews ?? 0;
      row.minutes += delta.minutes ?? 0;
    },
    get: (day) => clone(dayRow(day) ?? null),
    listRange: (from, to) => clone(state.studyDays.filter((d) => d.day >= from && d.day <= to).sort((a, b) => byString(a.day, b.day))),
    listStudiedDays: () => state.studyDays.filter((d) => d.xp > 0 || d.legacy).map((d) => d.day).sort(),
    setGoalMet(day) {
      studyDays.addToDay(day, {});
      const row = dayRow(day);
      if (row.goalMet) return false;
      row.goalMet = true;
      return true;
    },
    countGoalMetDays: () => state.studyDays.filter((d) => d.goalMet).length,
    markLegacyDays(days) {
      let created = 0;
      for (const day of new Set(days)) {
        let row = dayRow(day);
        if (!row) {
          studyDays.addToDay(day, {});
          row = dayRow(day);
        }
        if (!(row.xp > 0 || row.legacy)) created += 1;
        row.legacy = true;
      }
      return created;
    },
  };

  const xp = {
    insert(e) {
      if (e.idempotencyKey && state.xp.some((x) => x.idempotencyKey === e.idempotencyKey)) return false;
      state.xp.push({ id: nextId('xp'), ...clone(e) });
      return true;
    },
    total: () => state.xp.reduce((t, e) => t + e.amount, 0),
    totalForDay: (day) => state.xp.filter((e) => e.dayKey === day).reduce((t, e) => t + e.amount, 0),
    listRecent: (limit) => clone([...state.xp].sort((a, b) => b.id - a.id).slice(0, limit)),
  };

  const badges = {
    listUnlocked: () => state.badges.map((b) => ({ badgeId: b.badgeId, unlockedAt: b.unlockedAt })),
    unlock(badgeId, at, context) {
      if (state.badges.some((b) => b.badgeId === badgeId)) return false;
      state.badges.push({ badgeId, unlockedAt: at, context: clone(context) });
      return true;
    },
  };

  const srsView = (row) => {
    const out = clone(row);
    delete out.createdDay;
    return out;
  };
  const srs = {
    get: (kind, refId) => {
      const row = state.srsCards.find((c) => c.kind === kind && c.refId === refId);
      return row ? srsView(row) : null;
    },
    getById: (id) => {
      const row = state.srsCards.find((c) => c.id === id);
      return row ? srsView(row) : null;
    },
    upsert(card) {
      let row = state.srsCards.find((c) => c.kind === card.kind && c.refId === card.refId);
      if (!Number.isInteger(card.box) || card.box < 1 || card.box > 6) throw new Error('CHECK constraint failed: box');
      if (!row) {
        row = { id: nextId('srs'), kind: card.kind, refId: card.refId, lapses: 0, reviews: 0, retired: false, lastReviewedAt: null, createdAt: card.createdAt, createdDay: card.createdDay };
        state.srsCards.push(row);
      }
      for (const key of ['box', 'dueDay', 'retired', 'lapses', 'reviews', 'lastReviewedAt']) if (card[key] !== undefined) row[key] = card[key];
      return srsView(row);
    },
    listDue: (kind, today, limit) => state.srsCards
      .filter((c) => c.kind === kind && !c.retired && c.dueDay <= today)
      .sort((a, b) => byString(a.dueDay, b.dueDay) || a.box - b.box || a.id - b.id)
      .slice(0, limit)
      .map(srsView),
    summary: (kind, today) => {
      const cards = state.srsCards.filter((c) => c.kind === kind);
      return { total: cards.length, due: cards.filter((c) => !c.retired && c.dueDay <= today).length, retired: cards.filter((c) => c.retired).length };
    },
    countCreatedOn: (kind, day) => state.srsCards.filter((c) => c.kind === kind && c.createdDay === day).length,
    insertReview(r) {
      if (!state.srsCards.some((c) => c.id === r.cardId)) throw new Error('FOREIGN KEY constraint failed: card_id');
      if (!['again', 'hard', 'good', 'easy'].includes(r.grade)) throw new Error('CHECK constraint failed: grade');
      const id = nextId('srsReview');
      state.srsReviews.push({ id, ...clone(r) });
      return id;
    },
    countReviews: ({ kind, day }) => state.srsReviews.filter((r) => r.kind === kind && (!day || r.dayKey === day)).length,
    listRefIds: (kind) => state.srsCards.filter((c) => c.kind === kind).map((c) => c.refId),
  };

  const plans = {
    get: (day) => clone(state.plans[day] ?? null),
    save(plan) {
      state.plans[plan.day] = clone(plan);
    },
  };

  const writingRow = (id) => state.writing.find((w) => w.id === id);
  const writing = {
    create(s) {
      if (!['essay', 'article', 'email', 'letter', 'report', 'review'].includes(s.genre)) throw new Error('CHECK constraint failed: genre');
      const row = {
        id: nextId('writing'), taskId: s.taskId, genre: s.genre, examSessionId: s.examSessionId ?? null, status: s.status ?? 'draft', text: s.text ?? '',
        wordCount: countWords(s.text ?? ''), version: 1, isFirstSubmission: false, selfScores: null, selfTotal: null, aiStatus: 'none', aiFeedback: null,
        aiModel: null, aiErrorCode: null, createdAt: s.createdAt, updatedAt: s.createdAt, submittedAt: null, submittedDay: null,
      };
      state.writing.push(row);
      return clone(row);
    },
    get: (id) => clone(writingRow(id) ?? null),
    findDraft: (taskId, examSessionId) => clone([...state.writing].reverse().find((w) => w.taskId === taskId && w.status === 'draft' && w.examSessionId === (examSessionId ?? null)) ?? null),
    update(id, patch, expectedVersion) {
      const row = writingRow(id);
      if (!row) throw new DomainError('NOT_FOUND', 'No existe esa entrega.');
      if (expectedVersion !== undefined && expectedVersion !== row.version) throw new DomainError('STALE_DRAFT', 'El borrador ha cambiado en otra pestaña.');
      if (patch.isFirstSubmission && state.writing.some((w) => w.id !== id && w.taskId === row.taskId && w.isFirstSubmission)) {
        throw new Error('UNIQUE constraint failed: writing_submission.task_id (ux_writing_first)');
      }
      if (patch.status !== undefined && !['draft', 'submitted'].includes(patch.status)) throw new Error('CHECK constraint failed: status');
      Object.assign(row, { updatedAt: clock.now() }, clone(patch));
      if (patch.text !== undefined) row.wordCount = countWords(patch.text);
      row.version += 1;
      return clone(row);
    },
    listByTask: (taskId) => clone(state.writing.filter((w) => w.taskId === taskId).sort((a, b) => a.createdAt - b.createdAt || a.id - b.id)),
    listRecent: (limit) => clone(state.writing.filter((w) => w.status === 'submitted').sort((a, b) => b.submittedAt - a.submittedAt || b.id - a.id).slice(0, limit)),
    listByExamSession: (examSessionId) => clone(state.writing.filter((w) => w.examSessionId === examSessionId)),
    hasSubmitted: (taskId) => state.writing.some((w) => w.taskId === taskId && w.status === 'submitted' && w.wordCount > 0),
    countSubmitted: () => state.writing.filter((w) => w.status === 'submitted' && w.wordCount > 0).length,
    submittedGenres: () => state.writing.filter((w) => w.status === 'submitted' && w.wordCount > 0 && w.isFirstSubmission).sort((a, b) => a.submittedAt - b.submittedAt || a.id - b.id).map((w) => w.genre),
    lastSubmittedDay: () => state.writing.filter((w) => w.status === 'submitted' && w.wordCount > 0).map((w) => w.submittedDay).sort().at(-1) ?? null,
    listFirstSubmissions: ({ sinceDay } = {}) => state.writing
      .filter((w) => w.isFirstSubmission && (!sinceDay || w.submittedDay >= sinceDay))
      .map((w) => ({ taskId: w.taskId, genre: w.genre, submittedAt: w.submittedAt, submittedDay: w.submittedDay, selfScores: clone(w.selfScores), selfTotal: w.selfTotal })),
    insertAiRequest(r) {
      if (!writingRow(r.submissionId)) throw new Error('FOREIGN KEY constraint failed: submission_id');
      const id = nextId('aiRequest');
      state.aiRequests.push({ id, ...clone(r), errorCode: null, inputTokens: null, outputTokens: null, finishedAt: null });
      return id;
    },
    finishAiRequest(id, patch) {
      Object.assign(state.aiRequests.find((r) => r.id === id), clone(patch));
    },
    expirePendingAi({ olderThan, errorCode, finishedAt }) {
      for (const r of state.aiRequests.filter((x) => x.status === 'pending' && x.requestedAt < olderThan)) Object.assign(r, { status: 'error', errorCode, finishedAt });
      const stale = state.writing.filter((w) => w.aiStatus === 'pending' && w.updatedAt < olderThan);
      for (const w of stale) Object.assign(w, { aiStatus: 'error', aiErrorCode: errorCode });
      return stale.length;
    },
    countAiRequestsForDay: (day) => state.aiRequests.filter((r) => r.dayKey === day).length,
    aiTokensForDay(day) {
      const done = state.aiRequests.filter((r) => r.dayKey === day && r.status === 'ok');
      return { inputTokens: done.reduce((n, r) => n + (r.inputTokens ?? 0), 0), outputTokens: done.reduce((n, r) => n + (r.outputTokens ?? 0), 0) };
    },
  };

  const speaking = {
    insertRecording(r) {
      if (!extOf(r.mimeType)) throw new Error('CHECK constraint failed: mime_type');
      const id = nextId('recording');
      const row = { id, ...clone(r), fileName: `${id}.${extOf(r.mimeType)}`, transcript: null, transcriptMeta: null };
      state.recordings.push(row);
      return clone(row);
    },
    getRecording: (id) => clone(state.recordings.find((r) => r.id === id) ?? null),
    listRecordings: ({ taskId, examSessionId } = {}) => clone(state.recordings.filter((r) => (taskId === undefined || r.taskId === taskId) && (examSessionId === undefined || r.examSessionId === examSessionId)).sort((a, b) => a.createdAt - b.createdAt || a.id - b.id)),
    saveTranscript(recordingId, { text, meta }) {
      const row = state.recordings.find((r) => r.id === recordingId);
      if (!row) return null;
      Object.assign(row, { transcript: text, transcriptMeta: clone(meta) });
      return clone(row);
    },
    insertAiFeedback(f) {
      const row = { id: nextId('aiFeedback'), taskId: f.taskId, recordingIds: clone(f.recordingIds), transcripts: clone(f.transcripts), feedback: clone(f.feedback), model: f.model, createdAt: f.createdAt, dayKey: f.dayKey };
      state.aiFeedback.push(row);
      return clone(row);
    },
    listAiFeedback: ({ taskId }) => clone(state.aiFeedback.filter((f) => f.taskId === taskId).sort((a, b) => b.createdAt - a.createdAt || b.id - a.id)),
    deleteRecording(id) {
      const index = state.recordings.findIndex((r) => r.id === id);
      if (index === -1) return false;
      state.recordings.splice(index, 1);
      return true;
    },
    countRecordings: () => state.recordings.length,
    totalRecordingBytes: () => state.recordings.reduce((t, r) => t + r.sizeBytes, 0),
    insertAssessment(a) {
      if ((a.scope === 'task' && !a.taskId) || (a.scope === 'exam' && !a.examSessionId)) throw new Error('CHECK constraint failed: scope');
      if (!(a.rawTotal >= 0 && a.rawTotal <= 60)) throw new Error('CHECK constraint failed: raw_total');
      if (a.isFirst && a.scope === 'task' && state.assessments.some((x) => x.scope === 'task' && x.taskId === a.taskId && x.isFirst)) {
        throw new Error('UNIQUE constraint failed: speaking_assessment.task_id (ux_speaking_first)');
      }
      const row = { id: nextId('assessment'), ...clone(a) };
      state.assessments.push(row);
      return clone(row);
    },
    listAssessments: ({ taskId, examSessionId } = {}) => clone(state.assessments.filter((a) => (taskId === undefined || a.taskId === taskId) && (examSessionId === undefined || a.examSessionId === examSessionId)).sort((a, b) => a.createdAt - b.createdAt || a.id - b.id)),
    hasFirstAssessment: (taskId) => state.assessments.some((a) => a.scope === 'task' && a.taskId === taskId && a.isFirst),
    assessedParts: () => [...new Set(state.assessments.filter((a) => a.scope === 'task' && a.part).map((a) => a.part))].sort(),
    lastAssessmentDay: () => state.assessments.map((a) => a.dayKey).sort().at(-1) ?? null,
    listFirstAssessments: ({ sinceDay } = {}) => state.assessments
      .filter((a) => a.isFirst && (!sinceDay || a.dayKey >= sinceDay))
      .map((a) => ({ scope: a.scope, taskId: a.taskId, examSessionId: a.examSessionId, createdAt: a.createdAt, dayKey: a.dayKey, scores: clone(a.scores), rawTotal: a.rawTotal })),
  };

  const examRow = (id) => state.examSessions.find((s) => s.id === id);
  const exams = {
    createSession(s) {
      if (state.examSessions.some((x) => x.examId === s.examId && x.status === 'in_progress')) throw new Error('UNIQUE constraint failed: exam_session.exam_id (ux_exam_in_progress)');
      const row = { id: nextId('examSession'), ...clone(s), status: 'in_progress', finishedAt: null, overallScale: null, grade: null };
      state.examSessions.push(row);
      return clone(row);
    },
    getSession: (id) => clone(examRow(id) ?? null),
    updateSession(id, patch) {
      if (!examRow(id)) throw new DomainError('NOT_FOUND', 'No existe esa sesión de simulacro.');
      Object.assign(examRow(id), clone(patch));
      return clone(examRow(id));
    },
    findInProgress: (examId) => clone(state.examSessions.find((s) => s.examId === examId && s.status === 'in_progress') ?? null),
    listSessions: ({ examId, status } = {}) => clone(state.examSessions.filter((s) => (!examId || s.examId === examId) && (!status || s.status === status)).sort((a, b) => b.startedAt - a.startedAt || b.id - a.id)),
    upsertAnswers(sessionId, answers, at) {
      if (answers.length > 0 && !examRow(sessionId)) throw new Error('FOREIGN KEY constraint failed: exam_session_id');
      for (const { questionId, response } of answers) {
        const row = state.examAnswers.find((a) => a.sessionId === sessionId && a.questionId === questionId);
        if (row) Object.assign(row, { response: clone(response), updatedAt: at });
        else state.examAnswers.push({ sessionId, questionId, response: clone(response), updatedAt: at });
      }
      return answers.length;
    },
    getAnswers: (sessionId) => Object.fromEntries(state.examAnswers.filter((a) => a.sessionId === sessionId).map((a) => [a.questionId, clone(a.response)])),
    savePaperResult(r) {
      if (!['rue', 'writing', 'listening', 'speaking'].includes(r.paper)) throw new Error('CHECK constraint failed: paper');
      if (!['scored', 'awaiting_self_assessment'].includes(r.status)) throw new Error('CHECK constraint failed: status');
      const index = state.paperResults.findIndex((x) => x.sessionId === r.sessionId && x.paper === r.paper);
      if (index === -1) state.paperResults.push(clone(r));
      else state.paperResults[index] = clone(r);
    },
    listPaperResults: (sessionId) => clone(state.paperResults.filter((r) => r.sessionId === sessionId)),
    countCompleted: () => state.examSessions.filter((s) => s.status === 'completed').length,
    bestOverall: () => {
      const values = state.examSessions.filter((s) => s.status === 'completed' && s.overallScale !== null).map((s) => s.overallScale);
      return values.length ? Math.max(...values) : null;
    },
    lastCompletedDay: () => {
      const times = state.examSessions.filter((s) => s.status === 'completed').map((s) => s.finishedAt);
      if (!times.length) return null;
      const d = new Date(Math.max(...times));
      return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    },
    firstCompletedByExam() {
      const first = new Map();
      for (const s of state.examSessions.filter((x) => x.status === 'completed').sort((a, b) => a.finishedAt - b.finishedAt)) {
        if (!first.has(s.examId)) first.set(s.examId, { examId: s.examId, finishedAt: s.finishedAt, overall: s.overallScale });
      }
      return [...first.values()];
    },
  };

  const migration = {
    getImport: (sourceKey) => clone(state.imports[sourceKey] ?? null),
    saveImport(r) {
      state.imports[r.sourceKey] = clone(r);
    },
  };

  const flags = {
    create(f) {
      const id = nextId('flag');
      state.flags.push({ id, taskId: f.taskId, questionId: f.questionId, response: f.response, note: f.note, createdAt: f.at });
      return id;
    },
    list: (limit) => clone([...state.flags].sort((a, b) => b.id - a.id).slice(0, limit)),
  };

  const streakFreezes = {
    listEarnedDays: () => state.streakFreezes.filter((f) => f.kind === 'earned').map((f) => f.dayKey).sort(byString),
    listUsedDays: () => state.streakFreezes.filter((f) => f.kind === 'used').map((f) => f.dayKey).sort(byString),
    balance: () => Math.max(0, state.streakFreezes.reduce((t, f) => t + (f.kind === 'earned' ? 1 : -1), 0)),
    earn: (day, at) => addFreeze('earned', day, at),
    use: (days, at) => days.reduce((total, day) => total + (addFreeze('used', day, at) ? 1 : 0), 0),
  };
  function addFreeze(kind, dayKey, createdAt) {
    if (state.streakFreezes.some((f) => f.kind === kind && f.dayKey === dayKey)) return false;
    state.streakFreezes.push({ kind, dayKey, createdAt });
    return true;
  }

  const challenges = {
    getWeek: (weekStart) => clone(state.challenges.filter((c) => c.weekStart === weekStart).sort((a, b) => a.slot - b.slot)),
    createWeek(weekStart, items, at) {
      if (state.challenges.some((c) => c.weekStart === weekStart)) return false;
      for (const item of items) {
        if (![1, 2, 3].includes(item.slot) || !(item.target > 0) || !(item.xp >= 0)) throw new Error('CHECK constraint failed: weekly_challenge');
      }
      if (new Set(items.map((i) => i.slot)).size !== items.length) throw new Error('UNIQUE constraint failed: weekly_challenge.slot');
      for (const item of items) {
        state.challenges.push({ weekStart, slot: item.slot, kind: item.kind, target: item.target, params: clone(item.params ?? {}), xp: item.xp, createdAt: at, completedAt: null });
      }
      return true;
    },
    complete(weekStart, slot, at) {
      const row = state.challenges.find((c) => c.weekStart === weekStart && c.slot === slot);
      if (!row || row.completedAt !== null) return false;
      row.completedAt = at;
      return true;
    },
    listWeeks(limit) {
      const weeks = [...new Set(state.challenges.map((c) => c.weekStart))].sort(byString).reverse().slice(0, limit);
      return weeks.map((weekStart) => {
        const rows = state.challenges.filter((c) => c.weekStart === weekStart);
        const done = rows.filter((c) => c.completedAt !== null);
        return { weekStart, total: rows.length, completed: done.length, xp: done.reduce((t, c) => t + c.xp, 0) };
      });
    },
    weekActivity(fromDay, toDay) {
      const inRange = (dayKey) => dayKey !== null && dayKey !== undefined && dayKey >= fromDay && dayKey <= toDay;
      const attemptsInRange = state.attempts.filter((a) => inRange(a.dayKey));
      const byComponent = (component) => attemptsInRange.filter((a) => a.component === component).length;
      return {
        answers: attemptsInRange.length,
        answersByComponent: { reading: byComponent('reading'), 'use-of-english': byComponent('use-of-english'), listening: byComponent('listening') },
        errorReviews: state.srsReviews.filter((r) => r.kind === 'error' && inRange(r.dayKey)).length,
        vocabReviews: state.srsReviews.filter((r) => r.kind === 'vocab' && inRange(r.dayKey)).length,
        writingSubmitted: state.writing.filter((w) => w.status === 'submitted' && w.wordCount > 0 && inRange(w.submittedDay)).length,
        speakingAssessed: state.assessments.filter((a) => inRange(a.dayKey)).length,
        mockPapers: state.xp.filter((e) => e.source === 'mock_paper' && inRange(e.dayKey)).length,
        minitestsPassed: state.xp.filter((e) => e.source === 'minitest_pass' && inRange(e.dayKey)).length,
      };
    },
  };

  const AI_FEATURES = ['explain', 'generate', 'generate_repair', 'speaking'];
  const isBilled = (c) => c.status === 'pending' || c.status === 'ok' || (c.status === 'error' && ['AI_REFUSED', 'AI_BAD_RESPONSE', 'AI_TIMEOUT'].includes(c.errorCode));
  const aiUsage = {
    insertCall(c) {
      if (!AI_FEATURES.includes(c.feature)) throw new Error('CHECK constraint failed: feature');
      const id = nextId('aiCall');
      state.aiCalls.push({
        id, feature: c.feature, refType: c.refType ?? null, refId: c.refId ?? null, dayKey: c.dayKey, model: c.model, status: 'pending', errorCode: null,
        inputTokens: null, outputTokens: null, cacheReadTokens: null, cacheWriteTokens: null, requestedAt: c.requestedAt, finishedAt: null,
      });
      return id;
    },
    finishCall(id, p) {
      if (!['ok', 'error'].includes(p.status)) throw new Error('CHECK constraint failed: status');
      const row = state.aiCalls.find((c) => c.id === id);
      if (!row) return;
      Object.assign(row, {
        status: p.status, errorCode: p.errorCode ?? null, model: p.model ?? row.model, refId: p.refId ?? row.refId, inputTokens: p.inputTokens ?? null,
        outputTokens: p.outputTokens ?? null, cacheReadTokens: p.cacheReadTokens ?? null, cacheWriteTokens: p.cacheWriteTokens ?? null, finishedAt: p.finishedAt,
      });
    },
    countBilledForDay: (feature, day) => state.aiCalls.filter((c) => c.feature === feature && c.dayKey === day && isBilled(c)).length,
    hasPending: (feature, sinceAt) => state.aiCalls.some((c) => c.feature === feature && c.status === 'pending' && c.requestedAt >= sinceAt),
    expirePending({ olderThan, finishedAt }) {
      const stale = state.aiCalls.filter((c) => c.status === 'pending' && c.requestedAt < olderThan);
      for (const c of stale) Object.assign(c, { status: 'error', errorCode: timeoutIsBilled(c.feature) ? 'AI_TIMEOUT' : 'AI_UNAVAILABLE', finishedAt });
      return stale.length;
    },
    usageForDay(day) {
      const sum = (rows, field) => rows.reduce((t, r) => t + (r[field] ?? 0), 0);
      return AI_FEATURES.slice().sort(byString).flatMap((feature) => {
        const rows = state.aiCalls.filter((c) => c.feature === feature && c.dayKey === day);
        if (rows.length === 0) return [];
        return [{
          feature, calls: rows.length, billedCalls: rows.filter(isBilled).length, inputTokens: sum(rows, 'inputTokens'), outputTokens: sum(rows, 'outputTokens'),
          cacheReadTokens: sum(rows, 'cacheReadTokens'), cacheWriteTokens: sum(rows, 'cacheWriteTokens'),
        }];
      });
    },
    getExplanation(questionId, responseKey) {
      const row = state.aiExplanations.find((e) => e.questionId === questionId && e.responseKey === responseKey);
      return row ? { keyHash: row.keyHash, model: row.model, payload: clone(row.payload), createdAt: row.createdAt } : null;
    },
    saveExplanation(e) {
      const row = { questionId: e.questionId, responseKey: e.responseKey, keyHash: e.keyHash, model: e.model, payload: clone(e.payload), createdAt: e.createdAt };
      const index = state.aiExplanations.findIndex((x) => x.questionId === e.questionId && x.responseKey === e.responseKey);
      if (index === -1) state.aiExplanations.push(row);
      else state.aiExplanations[index] = row;
    },
  };

  const GENERATED_TYPES = ['rue.p1', 'rue.p2', 'rue.p3', 'rue.p4', 'rue.p5'];
  const generatedView = (row) => ({
    id: row.id, type: row.type, paper: 'rue', part: Number(row.type.split('.p')[1]), pool: 'generated', title: row.title, difficulty: row.difficulty,
    tags: clone(row.tags), topicId: null, publicPayload: clone(row.publicPayload), privatePayload: {},
    questionIds: state.generatedQuestions.filter((q) => q.taskId === row.id).sort((a, b) => a.n - b.n).map((q) => q.id), sortOrder: 0,
    status: row.status, topic: row.topic, model: row.model, warnings: clone(row.warnings), flagNote: row.flagNote, createdAt: row.createdAt, flaggedAt: row.flaggedAt,
  });
  const generated = {
    nextSequence() {
      const next = Number(state.kv.generated_seq ?? 0) + 1;
      state.kv.generated_seq = String(next);
      return next;
    },
    insert(task, questions) {
      if (!GENERATED_TYPES.includes(task.type)) throw new Error('CHECK constraint failed: type');
      if (state.generatedTasks.some((t) => t.id === task.id)) throw new Error('UNIQUE constraint failed: generated_task.id');
      const ids = new Set();
      for (const q of questions) {
        if (ids.has(q.id) || state.generatedQuestions.some((x) => x.id === q.id)) throw new Error('UNIQUE constraint failed: generated_question.id');
        ids.add(q.id);
      }
      state.generatedTasks.push({
        id: task.id, type: task.type, title: task.title, difficulty: task.difficulty, tags: clone(task.tags ?? []), topic: task.topic ?? null,
        source: clone(task.source), publicPayload: clone(task.publicPayload), warnings: clone(task.warnings ?? []), model: task.model, createdAt: task.createdAt,
        status: 'active', flagNote: null, flaggedAt: null, seq: nextId('generatedTask'),
      });
      for (const q of questions) state.generatedQuestions.push({ ...clone(q), evidence: q.evidence ?? null });
    },
    getTask: (id) => {
      const row = state.generatedTasks.find((t) => t.id === id);
      return row ? generatedView(row) : null;
    },
    list: ({ type, status } = {}) => state.generatedTasks
      .filter((t) => (type === undefined || t.type === type) && (status === undefined || t.status === status))
      .sort((a, b) => b.createdAt - a.createdAt || b.seq - a.seq)
      .map(generatedView),
    getQuestion: (id) => clone(state.generatedQuestions.find((q) => q.id === id) ?? null),
    listQuestions: (taskId) => clone(state.generatedQuestions.filter((q) => q.taskId === taskId).sort((a, b) => a.n - b.n)),
    setStatus(id, status, note, at) {
      if (!['active', 'flagged'].includes(status)) throw new Error('CHECK constraint failed: status');
      const row = state.generatedTasks.find((t) => t.id === id);
      if (!row) return null;
      Object.assign(row, { status, flagNote: status === 'flagged' ? (note ?? null) : null, flaggedAt: status === 'flagged' ? at : null });
      return generatedView(row);
    },
    remove(id) {
      const index = state.generatedTasks.findIndex((t) => t.id === id);
      if (index === -1) return false;
      state.generatedTasks.splice(index, 1);
      state.generatedQuestions = state.generatedQuestions.filter((q) => q.taskId !== id);
      return true;
    },
  };

  return { uow, kv, content, profile, secrets, attempts, theory, studyDays, xp, badges, srs, plans, writing, speaking, exams, migration, flags, streakFreezes, challenges, aiUsage, generated };
}
