// HealthService, MigrationService and the client error intake.
import { planLegacyImport, sanitizeLegacyState } from '../domain/legacy-import.js';
import { DomainError } from '../domain/errors.js';
import { idempotencyKey, xpFor } from '../domain/xp.js';
import { invalid } from './common.js';

export const LEGACY_SOURCE_KEY = 'b2prep_state_v2';
const HOUR_MS = 3_600_000;
const ERRORS_PER_HOUR = 50;

export function createHealthService({ adapters, clock, config, contentReport }) {
  const { content, kv } = adapters;
  function health() {
    const meta = content.getMeta();
    return {
      status: 'ok',
      app: 'learnish',
      version: config.version,
      time: clock.now(),
      today: clock.today(),
      sqliteDriver: config.sqliteDriver,
      lastBackupDay: kv.get('last_backup_day'),
      aiFake: Boolean(config.aiFake),
      content: {
        ok: Boolean(contentReport?.ok ?? true) && meta !== null,
        errorCount: contentReport?.errorCount ?? 0,
        hash: meta?.hash ?? null,
        loadedAt: meta?.loadedAt ?? null,
        counts: meta ? { tasks: meta.counts.tasks, questions: meta.counts.questions, theory: meta.counts.theory, cards: meta.counts.cards, exams: meta.counts.exams } : { tasks: 0, questions: 0, theory: 0, cards: 0, exams: 0 },
      },
    };
  }
  return { health };
}

export function createMigrationService({ adapters, clock, gamification }) {
  const { uow, migration, profile, studyDays } = adapters;

  function status() {
    const record = migration.getImport(LEGACY_SOURCE_KEY);
    return record ? { status: 'imported', importedAt: record.importedAt, summary: record.summary } : { status: 'pending' };
  }

  /** One-time import of the v1 state; calling it again returns `already_imported`. */
  function importLegacy({ sourceKey, state }) {
    if (sourceKey !== LEGACY_SOURCE_KEY) throw invalid('Origen de importación desconocido.');
    return uow.transaction(() => {
      const existing = migration.getImport(sourceKey);
      if (existing) return { status: 'already_imported', summary: existing.summary };
      const now = clock.now();
      const day = clock.today();
      const { state: clean, ignored } = sanitizeLegacyState(state);
      const plan = planLegacyImport(clean, { today: day, profile: profile.get() });

      if (plan.examDate) profile.update({ examDate: plan.examDate }, now);
      const created = studyDays.markLegacyDays(plan.studyDays);
      // The XP is booked to the oldest imported day, never to today: it must not fake a studied day,
      // extend the streak or meet today's goal. With no day before today there is nothing to book it to.
      const bookedDay = plan.studyDays.find((d) => d < day) ?? null;
      const xpGranted = bookedDay ? xpFor('legacy_import', { days: created }).amount : 0;
      const summary = { ...plan.summary, studyDaysImported: created, xpGranted, ignoredFields: ignored };
      migration.saveImport({ sourceKey, importedAt: now, summary, rawSnapshot: JSON.stringify(clean) });
      if (plan.nothingToImport) return { status: 'nothing_to_import', summary };
      const rewards = gamification.apply({ now, day, xpDay: bookedDay ?? day, skipStreakBadges: true }, [{ source: 'legacy_import', amount: xpGranted, refType: 'legacy', refId: sourceKey, idempotencyKey: idempotencyKey('legacy_import') }]);
      return { status: 'imported', summary, rewards };
    });
  }

  return { status, importLegacy };
}

export function createClientErrorService({ clock, errorLog }) {
  const recent = [];
  async function report({ message, stack, route }) {
    const now = clock.now();
    while (recent.length && now - recent[0] >= HOUR_MS) recent.shift();
    if (recent.length >= ERRORS_PER_HOUR) throw new DomainError('TOO_MANY_REQUESTS', 'Demasiados errores registrados esta hora.');
    recent.push(now);
    await errorLog.append({ message, stack, route, at: now });
  }
  return { report };
}
