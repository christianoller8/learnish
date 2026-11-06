// ProfileRepository and SecretRepository over SQLite.

const PROFILE_COLUMNS = {
  name: 'name',
  examDate: 'exam_date',
  dailyGoalXp: 'daily_goal_xp',
  theme: 'theme',
  motion: 'motion',
  confetti: 'confetti',
  albumSeenAt: 'album_seen_at',
  onboardingDone: 'onboarding_done',
  aiConsentAt: 'ai_consent_at',
};

const profileFromRow = (row) => ({
  name: row.name,
  examDate: row.exam_date,
  dailyGoalXp: row.daily_goal_xp,
  theme: row.theme,
  motion: row.motion,
  confetti: row.confetti === 1,
  albumSeenAt: row.album_seen_at,
  onboardingDone: row.onboarding_done === 1,
  aiConsentAt: row.ai_consent_at,
  createdAt: row.created_at,
  updatedAt: row.updated_at,
});

/**
 * @param {import('../driver.js').Db} db
 * @param {{ clock: import('../../../ports/clock.js').Clock }} options
 * @returns {import('../../../ports/profile.js').ProfileRepository}
 */
export function createProfileRepository(db, { clock }) {
  const read = () => db.prepare('SELECT * FROM profile WHERE id = 1').get();
  const get = () => {
    let row = read();
    if (!row) {
      const now = clock.now();
      db.prepare('INSERT INTO profile (id, created_at, updated_at) VALUES (1, @now, @now)').run({ now });
      row = read();
    }
    return profileFromRow(row);
  };
  return {
    get,
    update(patch, at) {
      get();
      const sets = [];
      const params = { at };
      for (const [field, column] of Object.entries(PROFILE_COLUMNS)) {
        if (patch[field] !== undefined) {
          sets.push(`${column} = @${field}`);
          params[field] = patch[field];
        }
      }
      db.prepare(`UPDATE profile SET ${[...sets, 'updated_at = @at'].join(', ')} WHERE id = 1`).run(params);
      return profileFromRow(read());
    },
  };
}

/**
 * @param {import('../driver.js').Db} db
 * @returns {import('../../../ports/secrets.js').SecretRepository}
 */
export function createSecretRepository(db) {
  const NAME = 'anthropic_api_key';
  const row = () => db.prepare('SELECT * FROM app_secret WHERE name = @name').get({ name: NAME });
  return {
    getApiKey: () => row()?.value ?? null,
    setApiKey(key, at) {
      db.prepare(
        `INSERT INTO app_secret (name, value, updated_at, last_tested_at, last_test_ok) VALUES (@name, @key, @at, NULL, NULL)
         ON CONFLICT(name) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at, last_tested_at = NULL, last_test_ok = NULL`,
      ).run({ name: NAME, key, at });
    },
    clearApiKey() {
      db.prepare('DELETE FROM app_secret WHERE name = @name').run({ name: NAME });
    },
    getApiKeyMeta() {
      const r = row();
      if (!r) return { configured: false, last4: null, updatedAt: null, lastTestedAt: null, lastTestOk: null };
      return {
        configured: true,
        last4: r.value.slice(-4),
        updatedAt: r.updated_at,
        lastTestedAt: r.last_tested_at,
        lastTestOk: r.last_test_ok === null ? null : r.last_test_ok === 1,
      };
    },
    recordKeyTest(ok, at) {
      db.prepare('UPDATE app_secret SET last_tested_at = @at, last_test_ok = @ok WHERE name = @name').run({ name: NAME, at, ok });
    },
  };
}
