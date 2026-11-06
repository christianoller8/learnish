import { expect, it } from 'vitest';
import { contractSuite } from './support.js';

/** Contract of SecretRepository (adapters.secrets). */
export function runSecretsContract(label, makeAdapters) {
  contractSuite(`SecretRepository contract: ${label}`, makeAdapters, (use) => {
    it('has no key at first', () => {
      const { secrets } = use().adapters;
      expect(secrets.getApiKey()).toBeNull();
      expect(secrets.getApiKeyMeta()).toEqual({ configured: false, last4: null, updatedAt: null, lastTestedAt: null, lastTestOk: null });
    });

    it('stores the key and exposes only masked metadata', () => {
      const { secrets } = use().adapters;
      secrets.setApiKey('sk-ant-api03-abcdefgh1234', 100);
      expect(secrets.getApiKey()).toBe('sk-ant-api03-abcdefgh1234');
      const meta = secrets.getApiKeyMeta();
      expect(meta).toEqual({ configured: true, last4: '1234', updatedAt: 100, lastTestedAt: null, lastTestOk: null });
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
      expect(secrets.getApiKeyMeta()).toEqual({ configured: true, last4: 'bbbb', updatedAt: 300, lastTestedAt: null, lastTestOk: null });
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
  });
}
