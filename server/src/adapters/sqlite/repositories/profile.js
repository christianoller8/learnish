// ProfileRepository and SecretRepository over SQLite.
import { plainCipher } from '../cipher.js';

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
  readingSize: 'reading_size',
  contrast: 'contrast',
  sounds: 'sounds',
  reminderEnabled: 'reminder_enabled',
  reminderTime: 'reminder_time',
  speechConsentAt: 'speech_consent_at',
  tourDoneAt: 'tour_done_at',
  targetScale: 'target_scale',
  weeklySeenWeek: 'weekly_seen_week',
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
  readingSize: row.reading_size,
  contrast: row.contrast,
  sounds: row.sounds === 1,
  reminderEnabled: row.reminder_enabled === 1,
  reminderTime: row.reminder_time,
  speechConsentAt: row.speech_consent_at,
  tourDoneAt: row.tour_done_at,
  targetScale: row.target_scale,
  weeklySeenWeek: row.weekly_seen_week,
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

/** How long an unreadable key stays remembered as unreadable (5 minutes). */
export const FAILED_READ_TTL_MS = 5 * 60 * 1000;

/**
 * The key is sealed with `cipher` before it reaches the table (MEJORAS R16); the decrypted value lives in memory for
 * the life of the repository, so a slow cipher (DPAPI through PowerShell) is only paid for once. A stored key is opened
 * with the cipher named in its row (`cipher.forName`), whatever cipher seals new keys. Successes are cached for good, and
 * so is a failure (by the stored value) but only for FAILED_READ_TTL_MS: an unreadable key is not decrypted again on every
 * call, and a one-off DPAPI/PowerShell hiccup does not keep it unreadable until the next restart.
 * @param {import('../driver.js').Db} db
 * @param {{ cipher?: import('../../../types.js').SecretCipher, warn?: (message: string) => void, now?: () => number }} [options]
 * @returns {import('../../../ports/secrets.js').SecretRepository}
 */
export function createSecretRepository(db, { cipher = plainCipher, warn = () => {}, now = Date.now } = {}) {
  const NAME = 'anthropic_api_key';
  const row = () => db.prepare('SELECT * FROM app_secret WHERE name = @name').get({ name: NAME });
  /** @type {{ stored: string, cipher: string, plain: string } | null} */
  let cache = null;
  /** @type {{ stored: string, cipher: string, at: number } | null} the row that could not be opened (warned once per attempt) */
  let failed = null;

  const sealerFor = (name) => (cipher.forName ? cipher.forName(name) : cipher.name === name ? cipher : null);

  /** The key in the clear, or null when the stored value cannot be opened. */
  const open = (r) => {
    if (cache && cache.stored === r.value && cache.cipher === r.cipher) return cache.plain;
    if (failed && failed.stored === r.value && failed.cipher === r.cipher && now() - failed.at < FAILED_READ_TTL_MS) return null;
    let plain = null;
    let reason = null;
    if (r.cipher === 'plain') plain = r.value;
    else {
      try {
        const sealer = sealerFor(r.cipher);
        if (sealer) plain = sealer.decrypt(r.value);
        else reason = `la copia usa el cifrado ${r.cipher}, que no está disponible`;
      } catch (error) {
        reason = error.message;
      }
    }
    if (plain === null) {
      failed = { stored: r.value, cipher: r.cipher, at: now() };
      warn(`No puedo abrir la clave de Anthropic guardada (${r.cipher}): ${reason}. Vuelve a pegarla en Ajustes.`);
      return null;
    }
    cache = { stored: r.value, cipher: r.cipher, plain };
    return plain;
  };

  return {
    getApiKey() {
      const r = row();
      return r ? open(r) : null;
    },
    setApiKey(key, at) {
      const stored = cipher.encrypt(key);
      db.prepare(
        `INSERT INTO app_secret (name, value, cipher, last4, updated_at, last_tested_at, last_test_ok) VALUES (@name, @stored, @cipher, @last4, @at, NULL, NULL)
         ON CONFLICT(name) DO UPDATE SET value = excluded.value, cipher = excluded.cipher, last4 = excluded.last4, updated_at = excluded.updated_at,
           last_tested_at = NULL, last_test_ok = NULL`,
      ).run({ name: NAME, stored, cipher: cipher.name, last4: key.slice(-4), at });
      cache = { stored, cipher: cipher.name, plain: key };
      failed = null;
    },
    clearApiKey() {
      db.prepare('DELETE FROM app_secret WHERE name = @name').run({ name: NAME });
      cache = null;
      failed = null;
    },
    ensureEncrypted() {
      const r = row();
      if (!r || r.cipher !== 'plain' || cipher.name === 'plain') return false;
      db.prepare('UPDATE app_secret SET value = @stored, cipher = @cipher, last4 = COALESCE(last4, @last4) WHERE name = @name').run({
        name: NAME, stored: cipher.encrypt(r.value), cipher: cipher.name, last4: r.value.slice(-4),
      });
      cache = { stored: row().value, cipher: cipher.name, plain: r.value };
      return true;
    },
    getApiKeyMeta() {
      const r = row();
      if (!r) return { configured: false, last4: null, updatedAt: null, lastTestedAt: null, lastTestOk: null, cipher: null, readable: null };
      return {
        configured: true,
        last4: r.last4 ?? (r.cipher === 'plain' ? r.value.slice(-4) : null),
        updatedAt: r.updated_at,
        lastTestedAt: r.last_tested_at,
        lastTestOk: r.last_test_ok === null ? null : r.last_test_ok === 1,
        cipher: r.cipher,
        readable: open(r) !== null,
      };
    },
    recordKeyTest(ok, at) {
      db.prepare('UPDATE app_secret SET last_tested_at = @at, last_test_ok = @ok WHERE name = @name').run({ name: NAME, at, ok });
    },
  };
}
