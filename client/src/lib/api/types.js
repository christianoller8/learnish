/**
 * JSDoc typedefs for the REST contract (ARCHITECTURE §3.3 and §7). Import with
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
 * @property {{ current: number, longest: number, extendedToday: boolean }} streak
 * @property {{ goalXp: number, todayXp: number, met: boolean, justMet: boolean }} dailyGoal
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
 *
 * @typedef {object} Gamification
 * @property {{ total: number, today: number }} xp
 * @property {LevelInfo} level
 * @property {{ level: number, title: string, xpToReach: number }[]} levels
 * @property {{ id: string, name: string, descriptionEs: string, icon: string, tier: Tier, xp: number, unlockedAt: number|null, progress: { current: number, target: number }|null }[]} badges
 * @property {{ current: number, longest: number, studiedToday: boolean }} streak
 * @property {{ goalXp: number, todayXp: number, met: boolean, bonusXp: number }} dailyGoal
 * @property {{ from: string, to: string, days: { date: string, studied: boolean, goalMet: boolean }[], tasksCompleted: number, vocabReviews: number, studyMinutes: number }} week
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
 *
 * @typedef {object} Health
 * @property {'ok'} status
 * @property {string} app
 * @property {string} version
 * @property {string} sqliteDriver
 * @property {string} today
 * @property {{ ok: boolean, errorCount: number, hash: string, loadedAt: number, counts: Record<string, number> }} content
 */

export {};
