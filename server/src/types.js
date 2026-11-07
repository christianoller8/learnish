// Shared JSDoc typedefs (ARCHITECTURE §3.3 and §0.2). This file has no runtime code.
// Fields not spelled out in the architecture follow the tables of §4 (camelCase of the columns).

/** @typedef {string} DayKey  'YYYY-MM-DD', local date */
/** @typedef {'reading'|'use-of-english'|'writing'|'listening'|'speaking'} Component */
/** @typedef {'rue'|'writing'|'listening'|'speaking'} Paper */
/** @typedef {'rue.p1'|'rue.p2'|'rue.p3'|'rue.p4'|'rue.p5'|'rue.p6'|'rue.p7'|'writing.p1'|'writing.p2'|'listening.p1'|'listening.p2'|'listening.p3'|'listening.p4'|'speaking.p1'|'speaking.p2'|'speaking.p3'|'speaking.p4'|'drill'} TaskType */
/** @typedef {'practice'|'mock'|'minitest'|'generated'} Pool  `generated` only appears in GeneratedTaskRecord. */
/** @typedef {'practice'|'review'|'minitest'|'mock'} AttemptMode */
/** @typedef {'choice'|'text'|'kwt'} AnswerFormat */
/** @typedef {'essay'|'article'|'email'|'letter'|'report'|'review'} Genre */
/** @typedef {'error'|'vocab'} SrsKind */
/** @typedef {'theory'|'task'|'vocab'} SearchKind */
/** @typedef {'again'|'hard'|'good'|'easy'} SrsGrade */
/** @typedef {'rue'|'writing'|'listening'|'speaking'} ExamPaper */
/** @typedef {{choice: number} | {text: string}} Response */
/** @typedef {string} XpSource  Source of an XP event (the list lives in the gamification rules, §6.4). */
/** @typedef {'AI_KEY_INVALID'|'AI_BILLING'|'AI_RATE_LIMITED'|'AI_UNAVAILABLE'|'AI_OFFLINE'|'AI_REFUSED'|'AI_BAD_RESPONSE'} AiErrorCode */

/**
 * @typedef {{ kind: 'choice', answer: number, optionCount: number }
 *   | { kind: 'text', answers: string[], singleWord: boolean, maxWords: number|null }
 *   | { kind: 'kwt', answers: string[], chunks: string[][]|null, keyword: string }} QuestionKey
 */

/**
 * @typedef {{ id: string, type: TaskType, paper: Paper, part: number|null, pool: Pool, title: string,
 *   difficulty: 1|2|3, tags: string[], topicId: string|null, publicPayload: object, privatePayload: object,
 *   questionIds: string[], sortOrder: number }} TaskRecord
 */

/**
 * @typedef {{ id: string, taskId: string, n: number, component: Component, format: AnswerFormat,
 *   marks: 1|2, key: QuestionKey, explanationEs: string, tags: string[],
 *   reviewMode: 'item'|'task', context: object|null, evidence: string|null }} QuestionRecord
 */

/** @typedef {{ id: string, kind: 'grammar'|'guide', title: string, payload: object, sortOrder: number }} TheoryRecord */
/** @typedef {{ id: string, title: string, payload: object, sortOrder: number }} DeckRecord */
/** @typedef {{ id: string, deck: string, payload: object, sortOrder: number }} VocabCardRecord */
/** @typedef {{ id: string, title: string, payload: object, sortOrder: number }} ExamRecord */
/** @typedef {{ tasks: number, questions: number, theory: number, decks: number, cards: number, exams: number }} ContentCounts */
/** @typedef {{ kind: SearchKind, refId: string, title: string, snippet: string, rank: number }} SearchHit */

/**
 * @typedef {{ tasks: TaskRecord[], questions: QuestionRecord[], theory: TheoryRecord[], decks: DeckRecord[],
 *   cards: VocabCardRecord[], exams: ExamRecord[],
 *   searchDocs: {kind: SearchKind, refId: string, title: string, body: string, tags: string}[] }} ContentBundle
 */

/**
 * Profile (ARCHITECTURE §4.1 and §0.2).
 * @typedef {{ name: string, examDate: DayKey|null, dailyGoalXp: number, theme: 'system'|'light'|'dark',
 *   motion: 'system'|'reduce'|'full', confetti: boolean, albumSeenAt: number|null, onboardingDone: boolean,
 *   aiConsentAt: number|null, readingSize: 's'|'m'|'l'|'xl', contrast: 'system'|'more', sounds: boolean,
 *   reminderEnabled: boolean, reminderTime: string, speechConsentAt: number|null, tourDoneAt: number|null,
 *   targetScale: 160|173|180, weeklySeenWeek: DayKey|null, createdAt: number, updatedAt: number }} Profile
 */

/**
 * Seals the API key at rest. Synchronous; `decrypt` throws when the stored text cannot be opened (MEJORAS R16).
 * `forName` (optional) returns the cipher called `name`, so a key is opened with the cipher that sealed it.
 * @typedef {{ name: 'plain'|'dpapi'|'aes-gcm', encrypt(plain: string): string, decrypt(stored: string): string, forName?(name: string): SecretCipher | null }} SecretCipher
 */

/**
 * @typedef {{ attemptId: number, questionId: string, taskId: string, taskTitle: string|null, n: number, component: Component,
 *   isCorrect: boolean, partial: boolean, answeredAt: number, dayKey: DayKey }} FirstAttemptRow
 */

/** @typedef {{ lang: 'en-GB'|'en-US'|'en', engine: 'web-speech'|'manual', edited: boolean, confidence: number|null, wordCount: number, savedAt: number }} TranscriptMeta */
/** @typedef {object} SpeakingFeedback  Structured output of the Speaking review (R19, SPEAKING_FEEDBACK_SCHEMA). */
/**
 * What Claude gets to explain a wrong answer (R10).
 * @typedef {{ taskType: TaskType, component: Component, format: AnswerFormat, instructions: string,
 *   context: { sentence?: string, options?: string[], stem?: string, keyword?: string, before?: string, after?: string,
 *     passage?: string, evidence?: string, sentences?: string[], script?: object[] },
 *   question: { n: number, stem?: string, options?: string[] }, responseText: string, score: number, maxScore: number,
 *   reason: string|null, correctAnswers: string[], explanationEs: string }} ExplainInput
 */
/** @typedef {{ type: 'rue.p1'|'rue.p2'|'rue.p3'|'rue.p4'|'rue.p5', difficulty: 1|2|3, topic: string|null, avoidTitles: string[], repair: { previous: object, issues: string[] }|null }} GenerateInput */
/**
 * What Claude gets to review a Speaking attempt (R19).
 * @typedef {{ taskType: TaskType, part: 1|2|3|4,
 *   task: { title: string, examinerPrompt?: string, questions?: string[], question?: string, followUp?: string,
 *     scenes?: { caption: string, description: string }[], centralQuestion?: string, prompts?: string[], decisionQuestion?: string, partnerLines?: string[] },
 *   takes: { recordingId: number, promptIndex: number, promptText: string|null, transcript: string, wordCount: number,
 *     durationMs: number, wordsPerMinute: number, engine: 'web-speech'|'manual', edited: boolean }[] }} SpeakingReviewInput
 */
/**
 * @typedef {{ taskId: string, recordingIds: number[], transcripts: { recordingId: number, promptIndex: number, text: string, wordCount: number }[],
 *   feedback: SpeakingFeedback, model: string, createdAt: number, dayKey: DayKey }} NewSpeakingAiFeedback
 */
/** @typedef {NewSpeakingAiFeedback & { id: number }} SpeakingAiFeedbackRecord */

/** @typedef {{ id: number, taskId: string, mode: AttemptMode, examSessionId: number|null, questionCount: number, answeredCount: number, score: number|null, maxScore: number|null, startedAt: number, finishedAt: number|null }} SessionRecord */

/**
 * @typedef {{ questionId: string, sessionId: number, taskId: string, taskType: TaskType, component: Component,
 *   mode: AttemptMode, response: Response, score: number, maxScore: 1|2, isCorrect: boolean,
 *   isFirstAttempt: boolean, answeredAt: number, dayKey: DayKey }} NewAttempt
 */
/** @typedef {NewAttempt & { id: number, acceptedByUser: boolean }} AttemptRecord */
/** @typedef {{ taskId: string, sessions: number, completedSessions: number, bestScore: number|null, bestMax: number|null, lastAt: number|null, firstCompletedAt: number|null }} TaskProgressRow */

/** @typedef {{ day: DayKey, xp: number, firstScore: number, firstMax: number, reviewCount: number, activityCount: number, tasksCompleted: number, vocabReviews: number, minutes: number, goalMet: boolean, legacy: boolean }} StudyDay */

/**
 * @typedef {{ source: XpSource, amount: number, refType: string|null, refId: string|null,
 *   idempotencyKey: string|null, occurredAt: number, dayKey: DayKey }} NewXpEvent
 */
/** @typedef {NewXpEvent & { id: number }} XpEvent */

/**
 * @typedef {{ id: number, kind: SrsKind, refId: string, box: number, dueDay: DayKey, retired: boolean,
 *   lapses: number, reviews: number, createdAt: number, lastReviewedAt: number|null }} SrsCard
 */
/** @typedef {{ kind: SrsKind, refId: string, box: number, dueDay: DayKey, retired?: boolean, lapses?: number, reviews?: number, createdAt: number, createdDay: DayKey, lastReviewedAt?: number|null }} SrsCardInput */
/** @typedef {{ cardId: number, kind: SrsKind, grade: SrsGrade, boxBefore: number, boxAfter: number, reviewedAt: number, dayKey: DayKey }} NewSrsReview */

/**
 * Item of the daily plan (ARCHITECTURE §6.9, §7.6, §0.2). `albumNumber` is the album slot of the task
 * when the item is a task, otherwise null.
 * @typedef {{ id: string, kind: string, titleEs: string, subtitleEs: string, route: string, estMinutes: number,
 *   xpEstimate: number, target: number, progress: number, done: boolean,
 *   albumNumber: number|null, stickerObtained: boolean }} PlanItem
 */
/** @typedef {{ date: DayKey, phase: string, daysToExam: number|null, focusComponent: Component|null, generatedAt: number, items: PlanItem[] }} DailyPlan */
/** @typedef {{ day: DayKey, generatedAt: number, plan: object }} StoredPlan  Plan without progress (§6.9). */

/** @typedef {{ taskId: string, genre: Genre, examSessionId: number|null, status: 'draft'|'submitted', text: string, createdAt: number }} NewWritingSubmission */
/**
 * @typedef {NewWritingSubmission & { id: number, wordCount: number, version: number, isFirstSubmission: boolean,
 *   selfScores: object|null, selfTotal: number|null, aiStatus: 'none'|'pending'|'done'|'error',
 *   aiFeedback: WritingFeedback|null, aiModel: string|null, aiErrorCode: string|null, updatedAt: number,
 *   submittedAt: number|null, submittedDay: DayKey|null }} WritingSubmissionRecord
 */
/** @typedef {{ submissionId: number, requestedAt: number, dayKey: DayKey, model: string, status: 'pending'|'ok'|'error' }} NewAiRequest */
/** @typedef {object} WritingReviewInput  Built by WritingService (§6.11). */
/** @typedef {object} WritingFeedback  Structured output of the AI review (§6.11). */

/** @typedef {{ taskId: string, part: 1|2|3|4, promptIndex: number, examSessionId: number|null, mimeType: string, durationMs: number, sizeBytes: number, createdAt: number }} NewRecording */
/** @typedef {NewRecording & { id: number, fileName: string, transcript: string|null, transcriptMeta: TranscriptMeta|null }} RecordingRecord */
/** @typedef {{ scope: 'task'|'exam', taskId: string|null, part: number|null, examSessionId: number|null, scores: object, rawTotal: number, isFirst: boolean, notes: string, createdAt: number, dayKey: DayKey }} NewSpeakingAssessment */
/** @typedef {NewSpeakingAssessment & { id: number }} SpeakingAssessmentRecord */

/** @typedef {{ examId: string, allowPause: boolean, currentPaper: ExamPaper|null, papers: object, startedAt: number }} NewExamSession */
/** @typedef {NewExamSession & { id: number, status: 'in_progress'|'completed'|'abandoned', finishedAt: number|null, overallScale: number|null, grade: string|null }} ExamSessionRecord */
/** @typedef {{ sessionId: number, paper: ExamPaper, status: 'scored'|'awaiting_self_assessment', components: object, breakdown: object[], completedAt: number }} PaperResultRecord */

/** @typedef {{ sourceKey: string, importedAt: number, summary: object, rawSnapshot: string }} LegacyImportRecord */
/** @typedef {{ id: number, taskId: string, questionId: string|null, response: string|null, note: string, createdAt: number }} FlagRecord */

/**
 * Album sticker (derived, §6.14 and §0.2). `variant` is the colour of the component for practice tasks,
 * `paper` for mini-tests, `ink` for mock exams. `isNew` = obtainedAt > profile.albumSeenAt (true if
 * albumSeenAt is null and the sticker exists).
 * @typedef {{ number: number, taskId: string, title: string, obtainedAt: number|null, score: number|null, maxScore: number|null,
 *   variant: 'reading'|'use-of-english'|'writing'|'listening'|'speaking'|'paper'|'ink'|'bronze'|'silver'|'gold'|'holo',
 *   component: Component|null, isNew: boolean }} AlbumSticker
 */

/**
 * Rewards of an action (ARCHITECTURE §3.3). `sticker` is the album sticker just obtained, if any.
 * @typedef {{ xpGained: number, xpTotal: number,
 *   items: {source: XpSource, amount: number, labelEs: string}[],
 *   level: { level: number, title: string, xpIntoLevel: number, xpForNextLevel: number|null, progress: number, leveledUp: boolean, previousLevel: number },
 *   badgesUnlocked: { id: string, name: string, descriptionEs: string, icon: string, tier: 'bronze'|'silver'|'gold'|'holo', xp: number }[],
 *   sticker: { number: number, taskId: string, pageId: string, pageTitleEs: string, component: Component, score: number|null, maxScore: number|null, variant: AlbumSticker['variant'], isNew: boolean } | null,
 *   streak: { current: number, longest: number, extendedToday: boolean, freezes: number, freezeEarned: boolean },
 *   challengesCompleted: { weekStart: DayKey, slot: 1|2|3, kind: string, titleEs: string, xp: number }[],
 *   dailyGoal: { goalXp: number, todayXp: number, met: boolean, justMet: boolean } }} Rewards
 */

/** @typedef {'explain'|'generate'|'generate_repair'|'speaking'} AiFeature */
/** @typedef {{ inputTokens: number, outputTokens: number, cacheReadTokens: number, cacheWriteTokens: number }} AiUsage */
/** @typedef {{ whyWrongEs: string, whyRightEs: string, tipEs: string }} ExplanationPayload */
/** @typedef {{ weekStart: DayKey, slot: 1|2|3, kind: string, target: number, params: object, xp: number, createdAt: number, completedAt: number|null }} WeeklyChallengeRecord */
/**
 * @typedef {{ answers: number, answersByComponent: { reading: number, 'use-of-english': number, listening: number },
 *   errorReviews: number, vocabReviews: number, writingSubmitted: number, speakingAssessed: number,
 *   mockPapers: number, minitestsPassed: number }} WeekActivity
 */
/**
 * @typedef {{ id: string, type: TaskType, title: string, difficulty: 1|2|3, tags: string[], topic: string|null,
 *   source: object, publicPayload: object, warnings: string[], model: string, createdAt: number }} NewGeneratedTask
 */
/**
 * @typedef {TaskRecord & { pool: 'generated', status: 'active'|'flagged', topic: string|null, model: string,
 *   warnings: string[], flagNote: string|null, createdAt: number, flaggedAt: number|null }} GeneratedTaskRecord
 */

/**
 * All synchronous repositories plus `clock`; `storage`, `errorLog` and `ai` (async) come separately.
 * @typedef {{ uow: import('./ports/unit-of-work.js').UnitOfWork, kv: import('./ports/kv.js').AppKvRepository,
 *   content: import('./ports/content.js').ContentRepository, profile: import('./ports/profile.js').ProfileRepository,
 *   secrets: import('./ports/secrets.js').SecretRepository, attempts: import('./ports/attempts.js').AttemptRepository,
 *   theory: import('./ports/theory-progress.js').TheoryProgressRepository, studyDays: import('./ports/study-days.js').StudyDayRepository,
 *   xp: import('./ports/xp.js').XpRepository, badges: import('./ports/badges.js').BadgeRepository,
 *   srs: import('./ports/srs.js').SrsRepository, plans: import('./ports/plans.js').PlanRepository,
 *   writing: import('./ports/writing.js').WritingRepository, speaking: import('./ports/speaking.js').SpeakingRepository,
 *   exams: import('./ports/exams.js').ExamRepository, migration: import('./ports/migration.js').MigrationRepository,
 *   flags: import('./ports/flags.js').FlagRepository, streakFreezes: import('./ports/streak-freezes.js').StreakFreezeRepository,
 *   challenges: import('./ports/challenges.js').ChallengeRepository, aiUsage: import('./ports/ai-usage.js').AiUsageRepository,
 *   generated: import('./ports/generated.js').GeneratedRepository }} Adapters
 */

export {};
