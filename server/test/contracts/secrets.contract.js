import { describe, expect, it } from 'vitest';
import { contractSuite, createTestCipher } from './support.js';

/** Contract of SecretRepository (adapters.secrets). */
export function runSecretsContract(label, makeAdapters) {
  contractSuite(`SecretRepository contract: ${label}`, makeAdapters, (use) => {
    it('has no key at first', () => {
      const { secrets } = use().adapters;
      expect(secrets.getApiKey()).toBeNull();
      expect(secrets.getApiKeyMeta()).toEqual({ configured: false, last4: null, updatedAt: null, lastTestedAt: null, lastTestOk: null, cipher: null, readable: null });
    });

    it('stores the key and exposes only masked metadata', () => {
      const { secrets } = use().adapters;
      secrets.setApiKey('sk-ant-api03-abcdefgh1234', 100);
      expect(secrets.getApiKey()).toBe('sk-ant-api03-abcdefgh1234');
      const meta = secrets.getApiKeyMeta();
      expect(meta).toEqual({ configured: true, last4: '1234', updatedAt: 100, lastTestedAt: null, lastTestOk: null, cipher: 'plain', readable: true });
      expect(JSON.stringify(meta)).not.toContain('abcdefgh');
    });

    it('records the result of a key test', () => {
      const { secrets } = use().adapters;
      secrets.setApiKey('key-aaaa', 100);
      secrets.recordKeyTest(true, 200);
      expect(secrets.getApiKeyMeta()).toMatchObject({ lastTestedAt: 200, lastTestOk: true });
      secrets.recordKeyTest(false, 300);
      expect(secrets.getApiKeyMeta()).toMatchObject({ lastTestedAt: 300, lastTestOk: false });
    });

    it('forgets previous test results when the key is replaced', () => {
      const { secrets } = use().adapters;
      secrets.setApiKey('key-aaaa', 100);
      secrets.recordKeyTest(true, 200);
      secrets.setApiKey('key-bbbb', 300);
      expect(secrets.getApiKeyMeta()).toEqual({ configured: true, last4: 'bbbb', updatedAt: 300, lastTestedAt: null, lastTestOk: null, cipher: 'plain', readable: true });
    });

    it('ignores a key test when there is no key', () => {
      const { secrets } = use().adapters;
      secrets.recordKeyTest(true, 200);
      expect(secrets.getApiKeyMeta().configured).toBe(false);
      expect(secrets.getApiKeyMeta().lastTestedAt).toBeNull();
    });

    it('clears the key', () => {
      const { secrets } = use().adapters;
      secrets.setApiKey('key-aaaa', 100);
      secrets.clearApiKey();
      expect(secrets.getApiKey()).toBeNull();
      expect(secrets.getApiKeyMeta().configured).toBe(false);
      expect(() => secrets.clearApiKey()).not.toThrow();
    });

    describe('encryption at rest', () => {
      const KEY = 'sk-ant-api03-abcdefgh1234';

      it('stores the key encrypted and still hands it back in the clear', () => {
        const cipher = createTestCipher('aes-gcm');
        const { adapters, peekSecret } = use({ cipher });
        adapters.secrets.setApiKey(KEY, 100);
        const stored = peekSecret();
        expect(stored.cipher).toBe('aes-gcm');
        expect(stored.value).not.toContain('abcdefgh');
        expect(stored.last4).toBe('1234');
        expect(adapters.secrets.getApiKey()).toBe(KEY);
        expect(adapters.secrets.getApiKeyMeta()).toEqual({
          configured: true, last4: '1234', updatedAt: 100, lastTestedAt: null, lastTestOk: null, cipher: 'aes-gcm', readable: true,
        });
      });

      it('masks with last4 without decrypting', () => {
        const cipher = createTestCipher();
        const { adapters } = use({ cipher });
        adapters.secrets.setApiKey(KEY, 100);
        cipher.calls.decrypt = 0;
        expect(adapters.secrets.getApiKeyMeta().last4).toBe('1234');
        expect(cipher.calls.decrypt).toBe(0);
      });

      it('decrypts once and serves the next reads from memory', () => {
        const cipher = createTestCipher();
        const { adapters, reopen } = use({ cipher });
        adapters.secrets.setApiKey(KEY, 100);
        const fresh = reopen({ cipher }); // a new process: empty cache
        cipher.calls.decrypt = 0;
        expect(fresh.secrets.getApiKey()).toBe(KEY);
        expect(fresh.secrets.getApiKey()).toBe(KEY);
        expect(fresh.secrets.getApiKeyMeta().readable).toBe(true);
        expect(cipher.calls.decrypt).toBe(1);
      });

      it('returns null and reports readable = false when it cannot decrypt', () => {
        const cipher = createTestCipher();
        const { adapters, reopen } = use({ cipher });
        adapters.secrets.setApiKey(KEY, 100);
        const fresh = reopen({ cipher });
        cipher.failDecrypt = true;
        expect(fresh.secrets.getApiKey()).toBeNull();
        expect(fresh.secrets.getApiKeyMeta()).toMatchObject({ configured: true, last4: '1234', cipher: 'aes-gcm', readable: false });
      });

      it('cannot read a key sealed by a different cipher', () => {
        const { adapters, reopen } = use({ cipher: createTestCipher('dpapi') });
        adapters.secrets.setApiKey(KEY, 100);
        const other = reopen({ cipher: createTestCipher('aes-gcm') });
        expect(other.secrets.getApiKey()).toBeNull();
        expect(other.secrets.getApiKeyMeta()).toMatchObject({ cipher: 'dpapi', readable: false });
      });

      it('opens a key with the cipher named in its row when the cipher can look it up', () => {
        const dpapi = createTestCipher('dpapi');
        const aes = createTestCipher('aes-gcm');
        const { adapters, reopen } = use({ cipher: dpapi });
        adapters.secrets.setApiKey(KEY, 100);
        // A later start whose DPAPI self-test failed: new keys would be sealed with AES, but the stored one is still DPAPI.
        const flipped = reopen({ cipher: { ...aes, forName: (name) => ({ dpapi, 'aes-gcm': aes })[name] ?? null } });
        expect(flipped.secrets.getApiKey()).toBe(KEY);
        expect(flipped.secrets.getApiKeyMeta()).toMatchObject({ cipher: 'dpapi', readable: true });
      });

      it('does not retry a failed read until the stored value changes', () => {
        const cipher = createTestCipher();
        const { adapters, reopen } = use({ cipher });
        adapters.secrets.setApiKey(KEY, 100);
        const fresh = reopen({ cipher });
        cipher.failDecrypt = true;
        cipher.calls.decrypt = 0;
        expect(fresh.secrets.getApiKey()).toBeNull();
        expect(fresh.secrets.getApiKeyMeta().readable).toBe(false);
        expect(fresh.secrets.getApiKey()).toBeNull();
        expect(cipher.calls.decrypt).toBe(1); // a slow cipher (PowerShell) is not paid for again on every call
        cipher.failDecrypt = false;
        expect(fresh.secrets.getApiKey()).toBeNull(); // still the remembered failure: the row did not change
        fresh.secrets.setApiKey('sk-ant-api03-newkey5678', 200); // a new key replaces the row
        expect(fresh.secrets.getApiKey()).toBe('sk-ant-api03-newkey5678');
        expect(fresh.secrets.getApiKeyMeta().readable).toBe(true);
      });

      it('reads a key stored in the clear whatever the configured cipher', () => {
        const { adapters, reopen } = use();
        adapters.secrets.setApiKey(KEY, 100);
        const sealed = reopen({ cipher: createTestCipher() });
        expect(sealed.secrets.getApiKey()).toBe(KEY);
        expect(sealed.secrets.getApiKeyMeta()).toMatchObject({ cipher: 'plain', readable: true });
      });

      it('replaces the cached key when a new one is set and forgets it when cleared', () => {
        const { adapters } = use({ cipher: createTestCipher() });
        adapters.secrets.setApiKey('first-key-aaaa', 100);
        expect(adapters.secrets.getApiKey()).toBe('first-key-aaaa');
        adapters.secrets.setApiKey('second-key-bbbb', 200);
        expect(adapters.secrets.getApiKey()).toBe('second-key-bbbb');
        adapters.secrets.clearApiKey();
        expect(adapters.secrets.getApiKey()).toBeNull();
      });

      it('ensureEncrypted re-seals a key stored in the clear', () => {
        const { adapters, reopen, peekSecret } = use();
        adapters.secrets.setApiKey(KEY, 100);
        adapters.secrets.recordKeyTest(true, 150);
        const sealed = reopen({ cipher: createTestCipher() });
        expect(sealed.secrets.ensureEncrypted()).toBe(true);
        expect(peekSecret()).toMatchObject({ cipher: 'aes-gcm', last4: '1234' });
        expect(peekSecret().value).not.toContain('abcdefgh');
        expect(sealed.secrets.getApiKey()).toBe(KEY);
        expect(sealed.secrets.getApiKeyMeta()).toMatchObject({ updatedAt: 100, lastTestedAt: 150, lastTestOk: true, cipher: 'aes-gcm' });
        expect(sealed.secrets.ensureEncrypted()).toBe(false);
      });

      it('ensureEncrypted does nothing without a key or with the plain cipher', () => {
        const { adapters, reopen } = use();
        expect(reopen({ cipher: createTestCipher() }).secrets.ensureEncrypted()).toBe(false);
        adapters.secrets.setApiKey(KEY, 100);
        expect(adapters.secrets.ensureEncrypted()).toBe(false);
        expect(adapters.secrets.getApiKey()).toBe(KEY);
      });
    });
  });
}
