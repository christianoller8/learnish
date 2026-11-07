// Runs every contract suite against SQLite with each available driver (WORKPLAN §7 task 6).
import { runAttemptsContract } from '../contracts/attempts.contract.js';
import { runContentContract } from '../contracts/content.contract.js';
import { runBadgesContract, runStudyDaysContract, runXpContract } from '../contracts/gamification.contract.js';
import { runKvContract, runUnitOfWorkContract } from '../contracts/kv.contract.js';
import { runProfileContract } from '../contracts/profile.contract.js';
import { runSecretsContract } from '../contracts/secrets.contract.js';
import { runFlagsContract, runPlansContract, runTheoryContract } from '../contracts/small.contract.js';
import { runExamsContract, runMigrationContract } from '../contracts/exams.contract.js';
import { runPortShapeContract } from '../contracts/shape.contract.js';
import { runSpeakingContract } from '../contracts/speaking.contract.js';
import { runSrsContract } from '../contracts/srs.contract.js';
import { runWritingContract } from '../contracts/writing.contract.js';
import { runAiUsageContract } from '../contracts/ai-usage.contract.js';
import { runChallengesContract } from '../contracts/challenges.contract.js';
import { runGeneratedContract } from '../contracts/generated.contract.js';
import { runStreakFreezesContract } from '../contracts/streak-freezes.contract.js';
import { availableDrivers } from './drivers.js';
import { sqliteMakeAdapters } from './harness.js';

const drivers = await availableDrivers();

for (const driver of drivers) {
  const makeAdapters = await sqliteMakeAdapters(driver);
  const label = `sqlite (${driver})`;
  runPortShapeContract(label, makeAdapters);
  runKvContract(label, makeAdapters);
  runUnitOfWorkContract(label, makeAdapters);
  runContentContract(label, makeAdapters);
  runProfileContract(label, makeAdapters);
  runSecretsContract(label, makeAdapters);
  runAttemptsContract(label, makeAdapters);
  runTheoryContract(label, makeAdapters);
  runFlagsContract(label, makeAdapters);
  runPlansContract(label, makeAdapters);
  runStudyDaysContract(label, makeAdapters);
  runXpContract(label, makeAdapters);
  runBadgesContract(label, makeAdapters);
  runSrsContract(label, makeAdapters);
  runWritingContract(label, makeAdapters);
  runSpeakingContract(label, makeAdapters);
  runExamsContract(label, makeAdapters);
  runMigrationContract(label, makeAdapters);
  runStreakFreezesContract(label, makeAdapters);
  runChallengesContract(label, makeAdapters);
  runAiUsageContract(label, makeAdapters);
  runGeneratedContract(label, makeAdapters);
}
