// A key that could not be opened is remembered only for a while: a one-off DPAPI/PowerShell hiccup must not keep it
// unreadable until the next restart.
import { describe, expect, it } from 'vitest';
import { FAILED_READ_TTL_MS, createSecretRepository } from '../../src/adapters/sqlite/repositories/profile.js';
import { createTestCipher } from '../contracts/support.js';
import { availableDrivers } from './drivers.js';
import { sqliteMakeAdapters } from './harness.js';

const KEY = 'sk-ant-api03-abcdefgh1234';

for (const driver of await availableDrivers()) {
  const makeAdapters = await sqliteMakeAdapters(driver);

  describe(`SecretRepository failed read TTL (${driver})`, () => {
    const setup = () => {
      const cipher = createTestCipher();
      const made = makeAdapters({ cipher });
      made.adapters.secrets.setApiKey(KEY, 100);
      let at = 1_000_000;
      const clock = { now: () => at, advance: (ms) => { at += ms; } };
      const secrets = createSecretRepository(made.db, { cipher, now: clock.now }); // a new process: empty cache
      return { made, cipher, clock, secrets };
    };

    it('does not decrypt again while the remembered failure is fresh', () => {
      const { made, cipher, clock, secrets } = setup();
      cipher.failDecrypt = true;
      cipher.calls.decrypt = 0;
      expect(secrets.getApiKey()).toBeNull();
      clock.advance(FAILED_READ_TTL_MS - 1000);
      cipher.failDecrypt = false;
      expect(secrets.getApiKey()).toBeNull();
      expect(cipher.calls.decrypt).toBe(1);
      made.close();
    });

    it('tries again once the failure is older than the TTL, and a success stays cached', () => {
      const { made, cipher, clock, secrets } = setup();
      cipher.failDecrypt = true;
      expect(secrets.getApiKey()).toBeNull();
      cipher.failDecrypt = false;
      clock.advance(FAILED_READ_TTL_MS + 1);
      cipher.calls.decrypt = 0;
      expect(secrets.getApiKey()).toBe(KEY);
      clock.advance(10 * FAILED_READ_TTL_MS);
      expect(secrets.getApiKey()).toBe(KEY);
      expect(cipher.calls.decrypt).toBe(1);
      made.close();
    });

    it('keeps the failure remembered when the retry fails too, for another TTL', () => {
      const { made, cipher, clock, secrets } = setup();
      cipher.failDecrypt = true;
      cipher.calls.decrypt = 0;
      expect(secrets.getApiKey()).toBeNull();
      clock.advance(FAILED_READ_TTL_MS + 1);
      expect(secrets.getApiKey()).toBeNull();
      expect(secrets.getApiKey()).toBeNull();
      expect(cipher.calls.decrypt).toBe(2);
      made.close();
    });
  });
}
