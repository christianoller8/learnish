// GamificationService: the only place that builds `Rewards` (ARCHITECTURE §3.4, §6.4).
import { buildAlbum, buildSlots, pageTitleEs } from '../domain/album.js';
import { BADGES, badgeProgress, evaluateBadges } from '../domain/badges.js';
import { GOAL_BONUS, goalProgress } from '../domain/daily-goal.js';
import { addDays } from '../domain/dates.js';
import { levelInfo, levelTable } from '../domain/levels.js';
import { FREEZE_MAX, nextFreezeAtStreak, planFreezes, shouldEarnFreeze, streakInfo } from '../domain/streak.js';
import { buildWeek } from '../domain/week.js';
import { labelEs, xpItem } from '../domain/xp.js';

const PASS_RATIO = 0.8;

/**
 * `challenges` is the weekly-challenge service (R20); without it no challenge is created or completed.
 * @param {{ adapters: object, clock: object, challenges?: ReturnType<typeof import('./challenges.js').createChallengeService> }} deps
 */
export function createGamificationService({ adapters, clock, challenges = null }) {
  const { xp, badges, studyDays, attempts, writing, speaking, srs, exams, profile, content, streakFreezes, uow } = adapters;

  function collectStats(day, level, perfectTaskEvent, streakCurrent) {
    const recent = attempts.recentFirstAttempts(10);
    const genres = new Set(writing.submittedGenres().map((g) => (g === 'letter' ? 'email' : g)));
    return {
      firstAttempts: attempts.countFirstAttempts(),
      last10AllCorrect: recent.length === 10 && recent.every((a) => a.isCorrect),
      kwtFull: attempts.countFirstAttempts({ type: 'rue.p4', fullOnly: true }),
      wordFormationCorrect: attempts.countFirstAttempts({ type: 'rue.p3', fullOnly: true }),
      perfectTaskEvent,
      streakCurrent,
      goalMetDays: studyDays.countGoalMetDays(),
      writingSubmitted: writing.countSubmitted(),
      genresSubmitted: genres.size,
      listeningPartsCompleted: attempts.completedTaskTypes('listening').length,
      recordings: speaking.countRecordings(),
      speakingPartsAssessed: speaking.assessedParts().length,
      vocabReviews: srs.countReviews({ kind: 'vocab' }),
      errorCardsRetired: srs.summary('error', day).retired,
      minitestsPassed: attempts.countPassedMinitests(PASS_RATIO),
      mocksCompleted: exams.countCompleted(),
      bestMockOverall: exams.bestOverall(),
      level,
    };
  }

  /** Streak ending today or yesterday; protected days join runs without adding to them. */
  function currentStreak(day) {
    return streakInfo(studyDays.listStudiedDays(), day, { frozen: streakFreezes.listUsedDays() });
  }

  /**
   * Spends streak protectors on the days without study that they can cover, all or none of the gap (R11).
   * Idempotent: the days it protects stop being a gap.
   * @param {string} day
   * @returns {{ used: string[] }}
   */
  function settleStreak(day) {
    return uow.transaction(() => {
      const used = planFreezes({
        studied: studyDays.listStudiedDays(),
        frozen: streakFreezes.listUsedDays(),
        today: day,
        balance: streakFreezes.balance(),
      });
      if (used.length > 0) streakFreezes.use(used, clock.now());
      return { used };
    });
  }

  /**
   * Applies the XP items of a use case and builds the Rewards (order of §6.4).
   * Call it inside the transaction of the use case.
   *
   * @param {{ now?: number, day?: string, xpDay?: string, skipStreakBadges?: boolean, firstScore?: number, firstMax?: number, reviews?: number, tasksCompleted?: number,
   *   vocabReviews?: number, minutes?: number, perfectTaskEvent?: boolean,
   *   firstCompletion?: { taskId: string, score: number|null, maxScore: number|null } }} ctx
   * @param {{ source: string, amount: number, refType?: string|null, refId?: string|number|null, idempotencyKey?: string|null }[]} items
   */
  function apply(ctx, items) {
    const now = ctx.now ?? clock.now();
    const day = ctx.day ?? clock.today();
    // Legacy imports book their XP to past days: they neither move the streak nor the weekly challenges.
    const imported = ctx.xpDay !== undefined;

    // 0. A day without study may be covered by a protector before today counts.
    if (!imported) settleStreak(day);

    // 1. Previous state.
    const xpBefore = xp.total();
    const previousLevel = levelInfo(xpBefore).level;
    const xpTodayBefore = xp.totalForDay(day);

    const granted = [];
    const grant = (item, extra = {}) => {
      if (item.amount <= 0) return false;
      // `ctx.xpDay` books every XP of this call to another day (legacy import): today stays untouched.
      const bookedDay = ctx.xpDay ?? day;
      const inserted = xp.insert({
        source: item.source,
        amount: item.amount,
        refType: item.refType ?? null,
        refId: item.refId === undefined || item.refId === null ? null : String(item.refId),
        idempotencyKey: item.idempotencyKey ?? null,
        occurredAt: now,
        dayKey: bookedDay,
      });
      if (inserted) {
        granted.push({ ...xpItem(item.source, item.amount), ...extra });
        studyDays.addToDay(bookedDay, { xp: item.amount });
      }
      return inserted;
    };

    // 2. XP and study-day counters.
    for (const item of items) grant(item);
    studyDays.addToDay(day, {
      activities: 1,
      firstScore: ctx.firstScore,
      firstMax: ctx.firstMax,
      reviews: ctx.reviews,
      tasksCompleted: ctx.tasksCompleted,
      vocabReviews: ctx.vocabReviews,
      minutes: ctx.minutes,
    });

    // 2b. Weekly challenges reached by this operation (R20); their XP counts for the daily goal below.
    const challengesCompleted = [];
    const completeChallenges = () => {
      if (!challenges || imported) return;
      for (const reached of challenges.reached(day, now)) {
        if (!challenges.complete(reached.weekStart, reached.slot, now)) continue;
        grant(
          { source: 'weekly_challenge', amount: reached.xp, refType: 'challenge', refId: `${reached.weekStart}:${reached.slot}`, idempotencyKey: `challenge:${reached.weekStart}:${reached.slot}` },
          { labelEs: `${labelEs('weekly_challenge')}: ${reached.titleEs}` },
        );
        challengesCompleted.push({ weekStart: reached.weekStart, slot: reached.slot, kind: reached.kind, titleEs: reached.titleEs, xp: reached.xp });
      }
    };
    completeChallenges();

    // 3. Sticker of a first completion.
    let sticker = null;
    if (ctx.firstCompletion) {
      const slot = buildSlots(content.listTasks(), content.listExams()).find((s) => s.taskId === ctx.firstCompletion.taskId);
      if (slot) {
        sticker = {
          number: slot.number,
          taskId: slot.taskId,
          pageId: slot.pageId,
          pageTitleEs: pageTitleEs(slot.pageId),
          component: slot.component,
          score: ctx.firstCompletion.score ?? null,
          maxScore: ctx.firstCompletion.maxScore ?? null,
          variant: slot.variant,
          isNew: true,
        };
      }
    }

    // 4 and 5. Badges, then the daily goal, then badges again (the bonus can raise the level).
    const unlockBadges = () => {
      const unlocked = [];
      for (let round = 0; round < 3; round += 1) {
        const total = xp.total();
        // Imported days are not a streak earned by studying: streak badges wait for real study.
        const stats = collectStats(day, levelInfo(total).level, Boolean(ctx.perfectTaskEvent), ctx.skipStreakBadges ? 0 : currentStreak(day).current);
        const fresh = evaluateBadges(stats, badges.listUnlocked().map((b) => b.badgeId));
        if (fresh.length === 0) break;
        for (const id of fresh) {
          const badge = BADGES.find((b) => b.id === id);
          if (!badges.unlock(id, now, { day })) continue;
          unlocked.push({ id, name: badge.name, descriptionEs: badge.descriptionEs, icon: badge.icon, tier: badge.tier, xp: badge.xp });
          grant({ source: 'badge', amount: badge.xp, refType: 'badge', refId: id, idempotencyKey: `badge:${id}` }, { labelEs: `${labelEs('badge')}: ${badge.name}` });
        }
      }
      return unlocked;
    };
    const badgesUnlocked = unlockBadges();

    const profileRow = profile.get();
    const alreadyMet = studyDays.get(day)?.goalMet ?? false;
    const bonusToday = alreadyMet ? GOAL_BONUS : 0;
    const goal = goalProgress({ goalXp: profileRow.dailyGoalXp, todayXp: xp.totalForDay(day) - bonusToday, alreadyMet });
    if (goal.justMet && studyDays.setGoalMet(day)) {
      grant({ source: 'daily_goal', amount: GOAL_BONUS, refType: 'day', refId: day, idempotencyKey: `daily_goal:${day}` });
    }
    // The daily goal can be what a "goal days" challenge was waiting for; a challenge's XP can raise the level.
    completeChallenges();
    badgesUnlocked.push(...unlockBadges());

    // 6. Final state.
    const xpTotal = xp.total();
    const level = levelInfo(xpTotal);
    const xpTodayAfter = xp.totalForDay(day);
    const streak = streakInfo(studyDays.listStudiedDays(), day, { xpTodayBefore, xpTodayAfter, frozen: streakFreezes.listUsedDays() });
    // 7 days of streak win a protector (R11); a stock of 2 is the most that is kept.
    const freezeEarned = !imported
      && shouldEarnFreeze({ current: streak.current, extendedToday: streak.extendedToday, balance: streakFreezes.balance() })
      && streakFreezes.earn(day, now);
    return {
      xpGained: granted.reduce((total, item) => total + item.amount, 0),
      xpTotal,
      items: granted,
      level: { ...level, leveledUp: level.level > previousLevel, previousLevel },
      badgesUnlocked,
      sticker,
      streak: { current: streak.current, longest: streak.longest, extendedToday: streak.extendedToday, freezes: streakFreezes.balance(), freezeEarned },
      challengesCompleted,
      dailyGoal: { goalXp: profileRow.dailyGoalXp, todayXp: xpTodayAfter, met: goal.met || goal.justMet, justMet: goal.justMet },
    };
  }

  function overview() {
    const day = clock.today();
    settleStreak(day);
    const total = xp.total();
    const todayXp = xp.totalForDay(day);
    const profileRow = profile.get();
    const unlocked = new Map(badges.listUnlocked().map((b) => [b.badgeId, b.unlockedAt]));
    const frozen = streakFreezes.listUsedDays();
    const info = streakInfo(studyDays.listStudiedDays(), day, { frozen });
    const stats = collectStats(day, levelInfo(total).level, false, info.current);
    const week = buildWeek(day, studyDays.listRange(addDays(day, -13), addDays(day, 7)));
    const balance = streakFreezes.balance();
    const frozenDays = frozen.filter((d) => d > addDays(day, -30) && d <= day);
    const goalMet = studyDays.get(day)?.goalMet ?? false;
    const { isMax, ...level } = levelInfo(total);
    return {
      xp: { total, today: todayXp },
      level: { ...level, isMax },
      levels: levelTable(),
      badges: BADGES.map((badge) => ({
        id: badge.id,
        name: badge.name,
        descriptionEs: badge.descriptionEs,
        icon: badge.icon,
        tier: badge.tier,
        xp: badge.xp,
        unlockedAt: unlocked.get(badge.id) ?? null,
        progress: unlocked.has(badge.id) ? null : badgeProgress(badge.id, stats),
      })),
      streak: {
        current: info.current,
        longest: info.longest,
        studiedToday: info.studiedToday,
        freezes: { available: balance, max: FREEZE_MAX, nextAtStreak: nextFreezeAtStreak(info.current, balance), frozenDays, lastUsedDay: frozen.at(-1) ?? null },
      },
      dailyGoal: { goalXp: profileRow.dailyGoalXp, todayXp, met: goalMet, bonusXp: GOAL_BONUS },
      week: { ...week, days: week.days.map((d) => ({ ...d, frozen: frozen.includes(d.date) })) },
    };
  }

  function album() {
    const tasks = content.listTasks();
    const examList = content.listExams();
    const slots = buildSlots(tasks, examList);
    const progress = attempts.taskProgress(slots.map((s) => s.taskId));
    const obtained = {};
    for (const row of progress) {
      if (row.firstCompletedAt !== null) obtained[row.taskId] = { obtainedAt: row.firstCompletedAt, score: row.bestScore, maxScore: row.bestMax };
    }
    for (const first of writing.listFirstSubmissions()) {
      obtained[first.taskId] = { obtainedAt: first.submittedAt, score: first.selfTotal, maxScore: first.selfTotal === null ? null : 20 };
    }
    for (const first of speaking.listFirstAssessments()) {
      if (first.scope === 'task' && first.taskId) obtained[first.taskId] = { obtainedAt: first.createdAt, score: first.rawTotal, maxScore: 60 };
    }
    for (const first of exams.firstCompletedByExam()) {
      obtained[first.examId] = { obtainedAt: first.finishedAt, score: first.overall, maxScore: first.overall === null ? null : 190 };
    }
    return buildAlbum({
      tasks,
      exams: examList,
      obtained,
      albumSeenAt: profile.get().albumSeenAt,
      badges: { total: BADGES.length, obtained: badges.listUnlocked().length },
    });
  }

  function markAlbumSeen() {
    const at = clock.now();
    profile.update({ albumSeenAt: at }, at);
    return { albumSeenAt: at };
  }

  function listXpEvents(limit) {
    return { items: xp.listRecent(limit).map((e) => ({ id: e.id, occurredAt: e.occurredAt, source: e.source, labelEs: labelEs(e.source), amount: e.amount })) };
  }

  return { apply, overview, album, markAlbumSeen, listXpEvents, settleStreak };
}
