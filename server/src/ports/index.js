// Ports of the hexagonal backend (ARCHITECTURE §3.2): JSDoc contracts plus the method names
// each one must expose, so adapters and in-memory fakes can check their shape.
import { clockMethods } from './clock.js';
import { unitOfWorkMethods } from './unit-of-work.js';
import { appKvRepositoryMethods } from './kv.js';
import { contentRepositoryMethods } from './content.js';
import { profileRepositoryMethods } from './profile.js';
import { secretRepositoryMethods } from './secrets.js';
import { attemptRepositoryMethods } from './attempts.js';
import { theoryProgressRepositoryMethods } from './theory-progress.js';
import { studyDayRepositoryMethods } from './study-days.js';
import { xpRepositoryMethods } from './xp.js';
import { badgeRepositoryMethods } from './badges.js';
import { srsRepositoryMethods } from './srs.js';
import { planRepositoryMethods } from './plans.js';
import { writingRepositoryMethods } from './writing.js';
import { speakingRepositoryMethods } from './speaking.js';
import { examRepositoryMethods } from './exams.js';
import { migrationRepositoryMethods } from './migration.js';
import { flagRepositoryMethods } from './flags.js';
import { recordingStorageMethods } from './storage.js';
import { clientErrorLogMethods } from './error-log.js';
import { aiFeedbackClientMethods } from './ai.js';
import { streakFreezeRepositoryMethods } from './streak-freezes.js';
import { challengeRepositoryMethods } from './challenges.js';
import { aiUsageRepositoryMethods } from './ai-usage.js';
import { generatedRepositoryMethods } from './generated.js';

/**
 * Method names per entry of `Adapters` (synchronous repositories) and per async port.
 * @type {Record<string, string[]>}
 */
export const PORT_METHODS = {
  clock: clockMethods,
  uow: unitOfWorkMethods,
  kv: appKvRepositoryMethods,
  content: contentRepositoryMethods,
  profile: profileRepositoryMethods,
  secrets: secretRepositoryMethods,
  attempts: attemptRepositoryMethods,
  theory: theoryProgressRepositoryMethods,
  studyDays: studyDayRepositoryMethods,
  xp: xpRepositoryMethods,
  badges: badgeRepositoryMethods,
  srs: srsRepositoryMethods,
  plans: planRepositoryMethods,
  writing: writingRepositoryMethods,
  speaking: speakingRepositoryMethods,
  exams: examRepositoryMethods,
  migration: migrationRepositoryMethods,
  flags: flagRepositoryMethods,
  streakFreezes: streakFreezeRepositoryMethods,
  challenges: challengeRepositoryMethods,
  aiUsage: aiUsageRepositoryMethods,
  generated: generatedRepositoryMethods,
  storage: recordingStorageMethods,
  errorLog: clientErrorLogMethods,
  ai: aiFeedbackClientMethods,
};

/** Keys of `Adapters` that are synchronous. */
export const SYNC_ADAPTER_KEYS = ["uow","kv","content","profile","secrets","attempts","theory","studyDays","xp","badges","srs","plans","writing","speaking","exams","migration","flags","streakFreezes","challenges","aiUsage","generated"];

/** Keys of the asynchronous ports, which live next to `Adapters`, not inside it. */
export const ASYNC_PORT_KEYS = ['storage', 'errorLog', 'ai'];
