/**
 * Port SecretRepository (adapters.secrets).
 * Secrets; they never leave the server.
 *
 * Contract (ARCHITECTURE §3.2). Changing a signature after phase 0 needs the orchestrator's approval.
 * Types come from ../types.js.
 *
 * @typedef {object} SecretRepository
 * @property {Function} getApiKey `getApiKey(): string | null`
 * @property {Function} setApiKey `setApiKey(key: string, at: number): void`
 * @property {Function} clearApiKey `clearApiKey(): void`
 * @property {Function} getApiKeyMeta `getApiKeyMeta(): {configured: boolean, last4: string | null, updatedAt: number | null, lastTestedAt: number | null, lastTestOk: boolean | null}`
 * @property {Function} recordKeyTest `recordKeyTest(ok: boolean, at: number): void`
 */

/** Method names every implementation of SecretRepository must provide. */
export const secretRepositoryMethods = ["getApiKey","setApiKey","clearApiKey","getApiKeyMeta","recordKeyTest"];
