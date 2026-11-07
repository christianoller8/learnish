/**
 * Port SecretRepository (adapters.secrets).
 * Secrets; they never leave the server.
 *
 * Contract (ARCHITECTURE §3.2). Changing a signature after phase 0 needs the orchestrator's approval.
 * Types come from ../types.js.
 *
 * @typedef {object} SecretRepository
 * @property {Function} getApiKey `getApiKey(): string | null` - decrypts (cached in memory); null when there is no key or it cannot be opened
 * @property {Function} setApiKey `setApiKey(key: string, at: number): void` - seals the key with the configured cipher and stores `last4` and `cipher`
 * @property {Function} clearApiKey `clearApiKey(): void`
 * @property {Function} getApiKeyMeta `getApiKeyMeta(): {configured: boolean, last4: string | null, updatedAt: number | null, lastTestedAt: number | null, lastTestOk: boolean | null, cipher: 'plain'|'dpapi'|'aes-gcm' | null, readable: boolean | null}` - `last4` comes from the table, so masking never decrypts
 * @property {Function} recordKeyTest `recordKeyTest(ok: boolean, at: number): void`
 * @property {Function} ensureEncrypted `ensureEncrypted(): boolean` - re-seals a key stored with cipher 'plain' using the configured cipher; false when there is no key, it is already sealed, or the cipher is 'plain'
 */

/** Method names every implementation of SecretRepository must provide. */
export const secretRepositoryMethods = ["getApiKey","setApiKey","clearApiKey","getApiKeyMeta","recordKeyTest","ensureEncrypted"];
