/**
 * JSDoc typedefs for the REST contract (ARCHITECTURE §3.3 and §7, MEJORAS §2.10). Import with
 * `@type {import('../../lib/api/types.js').Rewards}`. Nothing is exported at runtime.
 *
 * @typedef {'reading'|'use-of-english'|'writing'|'listening'|'speaking'} Component
 * @typedef {'rue'|'writing'|'listening'|'speaking'} Paper
 * @typedef {{ choice: number } | { text: string }} Response
 *
 * @typedef {object} GradeResult
 * @property {string} questionId
 * @property {number} attemptId
 * @property {number} score
 * @property {1|2} maxScore
 * @property {boolean} correct
 * @property {boolean} partial
 * @property {boolean} isFirstAttempt
 * @property {string} [reason]
 * @property {Response} correctAnswer
 * @property {string[]} acceptedAnswers
 * @property {string} explanationEs
 * @property {boolean} canAccept
 * @property {string} [evidence]  Reading evidence sentence, present once the answer is graded (R8)
 *
 * @typedef {object} LevelInfo
 * @property {number} level
 * @property {string} title
 * @property {number} xpIntoLevel
 * @property {number|null} xpForNextLevel
 * @property {number} progress
 * @property {boolean} isMax
 *
 * @typedef {'bronze'|'silver'|'gold'|'holo'} Tier
 *
 * @typedef {object} BadgeUnlocked
 * @property {string} id
 * @property {string} name
 * @property {string} descriptionEs
 * @property {string} icon
 * @property {Tier} tier
 * @property {number} xp
 *
 * @typedef {object} Rewards
 * @property {number} xpGained
 * @property {number} xpTotal
 * @property {{ source: string, amount: number, labelEs: string }[]} items
 * @property {{ level: number, title: string, xpIntoLevel: number, xpForNextLevel: number|null, progress: number, leveledUp: boolean, previousLevel: number }} level
 * @property {BadgeUnlocked[]} badgesUnlocked
 * @property {{ number: number, taskId: string, pageId: string, pageTitleEs: string, component: Component, score: number|null, maxScore: number|null } | null} sticker
 * @property {{ current: number, longest: number, extendedToday: boolean, freezes: number, freezeEarned: boolean }} streak
 * @property {{ goalXp: number, todayXp: number, met: boolean, justMet: boolean }} dailyGoal
 * @property {{ weekStart: string, slot: number, kind: string, titleEs: string, xp: number }[]} challengesCompleted
 *
 * @typedef {object} Profile
 * @property {string} name
 * @property {string|null} examDate  YYYY-MM-DD
 * @property {number} dailyGoalXp  10..200, multiple of 10
 * @property {'system'|'light'|'dark'} theme
 * @property {'system'|'reduce'|'full'} motion
 * @property {boolean} confetti
 * @property {boolean} onboardingDone
 * @property {boolean} aiConsent
 * @property {number} createdAt
 * @property {'s'|'m'|'l'|'xl'} readingSize  size of English texts (R3)
 * @property {'system'|'more'} contrast  "more" forces high contrast (R5)
 * @property {boolean} sounds  optional WebAudio sounds (R14), off by default
 * @property {boolean} reminderEnabled
 * @property {string} reminderTime  HH:MM
 * @property {boolean} speechConsent  consent for browser speech recognition (R19)
 * @property {boolean} tourDone  guided tour finished or skipped (R20)
 * @property {160|173|180} targetScale  Cambridge scale target
 * @property {string|null} weeklySeenWeek  Monday (YYYY-MM-DD) of the last weekly summary seen
 *
 * @typedef {object} Gamification
 * @property {{ total: number, today: number }} xp
 * @property {LevelInfo} level
 * @property {{ level: number, title: string, xpToReach: number }[]} levels
 * @property {{ id: string, name: string, descriptionEs: string, icon: string, tier: Tier, xp: number, unlockedAt: number|null, progress: { current: number, target: number }|null }[]} badges
 * @property {{ current: number, longest: number, studiedToday: boolean, freezes: { available: number, max: number, nextAtStreak: number|null, frozenDays: string[], lastUsedDay: string|null } }} streak
 * @property {{ goalXp: number, todayXp: number, met: boolean, bonusXp: number }} dailyGoal
 * @property {{ from: string, to: string, days: { date: string, studied: boolean, goalMet: boolean, frozen: boolean }[], tasksCompleted: number, vocabReviews: number, studyMinutes: number }} week
 *
 * @typedef {object} SearchHit
 * @property {string} id
 * @property {string} title
 * @property {string} snippet  matches wrapped in ⟦ ⟧
 * @property {string} route
 * @property {Record<string, any>} meta
 *
 * @typedef {object} SearchResult
 * @property {string} query
 * @property {number} total
 * @property {{ kind: string, labelEs: string, items: SearchHit[] }[]} groups
 * @property {string|null} correctedQuery  typo-corrected query that produced the hits, or null
 *
 * @typedef {object} AiFeatureUsage
 * @property {'writing'|'explain'|'generate'|'speaking'} id
 * @property {string} labelEs
 * @property {string} model
 * @property {number} dailyLimit
 * @property {number} usedToday
 * @property {string} costEstimateUsd
 *
 * @typedef {object} AiSettings
 * @property {boolean} configured
 * @property {string|null} maskedKey
 * @property {number|null} updatedAt
 * @property {number|null} lastTestedAt
 * @property {boolean|null} lastTestOk
 * @property {string} model
 * @property {boolean} consent
 * @property {number} dailyLimit
 * @property {number} usedToday
 * @property {string} costEstimateUsd
 * @property {AiFeatureUsage[]} features
 * @property {string} keyStorage  how the key is stored at rest ('dpapi', 'aes-gcm' or 'plain')
 * @property {boolean} keyReadable  false when the stored key can no longer be decrypted
 * @property {number} spentTodayUsd
 *
 * @typedef {object} Health
 * @property {'ok'} status
 * @property {string} app
 * @property {string} version
 * @property {string} sqliteDriver
 * @property {string} today
 * @property {{ ok: boolean, errorCount: number, hash: string, loadedAt: number, counts: Record<string, number> }} content
 * @property {string|null} lastBackupDay  YYYY-MM-DD of the last daily copy
 * @property {boolean} aiFake  the server runs with the simulated AI (tests only)
 *
 * @typedef {object} TaskDetail
 * @property {object} task
 * @property {object} progress
 * @property {'content'|'generated'} origin
 * @property {{ status: 'active'|'flagged', model: string, createdAt: number, topic: string|null, flagNote: string|null, warnings: string[] }|null} generated
 *
 * @typedef {object} ComponentSeries
 * @property {number|null} windowDays
 * @property {string[]} weeks
 * @property {{ component: Component, labelEs: string, points: { week: string, accuracy: number|null, count: number }[] }[]} series
 *
 * @typedef {object} AnswerStripItem
 * @property {number} attemptId
 * @property {string} questionId
 * @property {string} taskId
 * @property {string} taskTitle
 * @property {number} n
 * @property {Component} component
 * @property {boolean} isCorrect
 * @property {boolean} partial
 * @property {number} answeredAt
 *
 * @typedef {object} Readiness
 * @property {'on-track'|'close'|'behind'|'insufficient-data'} status
 * @property {number|null} target
 * @property {number|null} estimate
 * @property {'mock'|'practice'|'mixed'|null} estimateSource
 * @property {number|null} practiceEstimate
 * @property {number|null} mockEstimate
 * @property {number|null} trendPerWeek
 * @property {number|null} projectedAtExam
 * @property {number|null} daysToExam
 * @property {string|null} examDate
 * @property {number|null} gap
 * @property {{ id: string, estimatedScale: number|null, gap: number|null }[]} components
 * @property {Component|null} weakest
 * @property {string} messageEs
 *
 * @typedef {object} WeeklySummary
 * @property {string} weekStart
 * @property {string} weekEnd
 * @property {number} studiedDays
 * @property {number} frozenDays
 * @property {number} goalMetDays
 * @property {number} xp
 * @property {number} minutes
 * @property {number} tasksCompleted
 * @property {number} vocabReviews
 * @property {number} errorReviews
 * @property {{ count: number, accuracy: number|null }} firstAttempts
 * @property {{ id: string, count: number, accuracy: number|null }[]} components
 * @property {number} stickers
 * @property {{ id: string, name: string, tier: Tier }[]} badges
 * @property {{ completed: number, total: number }} challenges
 * @property {{ xp: number, minutes: number, firstAttempts: number, accuracy: number|null }|null} previous
 * @property {string} headlineEs
 *
 * @typedef {object} WeeklyChallenge
 * @property {string} weekStart
 * @property {number} slot
 * @property {string} kind
 * @property {string} titleEs
 * @property {string} descriptionEs
 * @property {Component|null} component
 * @property {number} target
 * @property {number} progress
 * @property {number} xp
 * @property {number|null} completedAt
 *
 * @typedef {object} Explanation
 * @property {number} attemptId
 * @property {string} questionId
 * @property {string} model
 * @property {boolean} cached
 * @property {string} whyWrongEs
 * @property {string} whyRightEs
 * @property {string} tipEs
 * @property {number} createdAt
 *
 * @typedef {'rue.p1'|'rue.p2'|'rue.p3'|'rue.p4'|'rue.p5'} GenerationType
 *
 * @typedef {object} GeneratedTaskSummary
 * @property {string} id
 * @property {GenerationType} type
 * @property {string} title
 * @property {1|2|3} difficulty
 * @property {string|null} topic
 * @property {'active'|'flagged'} status
 * @property {number} questionCount
 * @property {number} createdAt
 * @property {string} model
 * @property {string[]} warnings
 * @property {string|null} flagNote
 * @property {{ sessions: number, completedSessions: number, bestScore: number|null, bestMax: number|null, lastAt: number|null }} progress
 *
 * @typedef {object} RecordingTranscript  `Recording.transcript`
 * @property {string} text
 * @property {string} lang
 * @property {'web-speech'|'manual'} engine
 * @property {boolean} edited
 * @property {number|null} confidence
 * @property {number} wordCount
 * @property {number} savedAt
 *
 * @typedef {object} SpeakingFeedbackScore
 * @property {number} score
 * @property {string} justificationEs
 *
 * @typedef {object} SpeakingFeedback
 * @property {{ grammarVocabulary: SpeakingFeedbackScore, discourseManagement: SpeakingFeedbackScore, interactiveCommunication: SpeakingFeedbackScore, globalAchievement: SpeakingFeedbackScore }} scores
 * @property {string} overallEs
 * @property {string[]} strengthsEs
 * @property {string[]} improvementsEs
 * @property {{ original: string, corrected: string, explanationEs: string, category: string }[]} corrections
 * @property {{ phrase: string, whenEs: string }[]} usefulLanguage
 * @property {string} taskAchievementEs
 * @property {string} transcriptCaveatEs
 *
 * @typedef {object} SpeakingFeedbackRecord
 * @property {number} id
 * @property {string} taskId
 * @property {number[]} recordingIds
 * @property {{ recordingId: number, promptIndex: number, text: string, wordCount: number }[]} transcripts
 * @property {SpeakingFeedback} feedback
 * @property {string} model
 * @property {number} createdAt
 */

export {};
