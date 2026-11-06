/**
 * Query keys for TanStack Query. Features never write keys by hand (ARCHITECTURE §8.6).
 * Static keys are arrays; parameterised ones are functions. Every family has an `all` prefix so a whole
 * family can be invalidated at once (`queryClient.invalidateQueries({ queryKey: qk.progress.all })`).
 */
export const qk = {
  health: ['health'],
  profile: ['profile'],
  catalog: ['catalog'],

  tasks: {
    all: ['tasks'],
    list: (filters = {}) => ['tasks', 'list', filters],
  },
  task: (id) => ['tasks', 'detail', id],

  theory: {
    all: ['theory'],
    list: ['theory', 'list'],
    detail: (id) => ['theory', 'detail', id],
  },

  exams: {
    all: ['exams'],
    list: ['exams', 'list'],
    detail: (id) => ['exams', 'detail', id],
  },
  examSessions: {
    all: ['exam-sessions'],
    list: (filters = {}) => ['exam-sessions', 'list', filters],
    detail: (id) => ['exam-sessions', 'detail', id],
    report: (id) => ['exam-sessions', 'report', id],
  },

  search: (q, limit) => ['search', q, limit ?? null],

  review: {
    all: ['review'],
    summary: ['review', 'summary'],
    errorQueue: (limit) => ['review', 'errors', 'queue', limit ?? null],
  },

  vocab: {
    all: ['vocab'],
    decks: ['vocab', 'decks'],
    cards: (deck) => ['vocab', 'cards', deck ?? null],
    queue: (deck, limit, newLimit) => ['vocab', 'queue', deck ?? null, limit ?? null, newLimit ?? null],
  },

  progress: {
    all: ['progress'],
    summary: (days) => ['progress', 'summary', days ?? null],
    history: (days) => ['progress', 'history', days ?? null],
    components: (days) => ['progress', 'components', days ?? null],
    answers: (component, days, limit) => ['progress', 'answers', component ?? null, days ?? null, limit ?? null],
    readiness: ['progress', 'readiness'],
    weekly: (week) => ['progress', 'weekly', week ?? null],
  },

  challenges: {
    all: ['challenges'],
    week: ['challenges', 'week'],
    history: (weeks) => ['challenges', 'history', weeks ?? null],
  },

  generated: {
    all: ['generated'],
    list: (filters = {}) => ['generated', 'list', filters],
  },
  explanation: (attemptId) => ['explanation', attemptId],

  gamification: ['gamification'],
  album: ['album'],
  xpEvents: (limit) => ['xp-events', limit ?? null],

  plan: {
    all: ['plan'],
    today: ['plan', 'today'],
  },

  settings: {
    ai: ['settings', 'ai'],
  },

  writing: {
    all: ['writing'],
    tasks: ['writing', 'tasks'],
    submissions: (taskId) => ['writing', 'submissions', taskId ?? null],
    submission: (id) => ['writing', 'submission', id],
    modelAnswer: (taskId) => ['writing', 'model-answer', taskId],
  },

  speaking: {
    all: ['speaking'],
    tasks: ['speaking', 'tasks'],
    recordings: (q = {}) => ['speaking', 'recordings', q],
    assessments: (q = {}) => ['speaking', 'assessments', q],
    feedback: (taskId) => ['speaking', 'feedback', taskId],
  },

  migration: {
    legacy: ['migration', 'legacy'],
  },
};

/**
 * Keys a reward-giving mutation invalidates (everything derived from XP, progress and the plan).
 */
export const REWARD_INVALIDATIONS = [qk.gamification, qk.album, qk.progress.all, qk.plan.today, qk.review.summary, qk.challenges.all];
