// Chooses the cipher that protects the API key at rest (MEJORAS R16).
import { join } from 'node:path';
import { createAesGcmCipher } from './aes-gcm.js';
import { createDpapiCipher } from './dpapi.js';

export { createAesGcmCipher, createDpapiCipher };

/**
 * `LEARNISH_SECRET_CIPHER=dpapi|aes-gcm` forces one. Otherwise Windows tries DPAPI behind an encrypt/decrypt
 * self-test and falls back to AES-256-GCM with a warning; every other system uses AES-256-GCM.
 *
 * The returned cipher is lazy: nothing is built, probed or spawned until something is sealed (`encrypt`) or its
 * `name` is read, and the self-test runs once. A stored key is opened with the cipher NAMED IN ITS ROW (`forName`),
 * so a self-test that fails once (slow PowerShell, antivirus) never makes a key sealed with the other cipher unreadable.
 * @param {{ platform?: string, env?: Record<string, string|undefined>, dataDir: string, execFileSync?: Function, warn?: (message: string) => void }} options
 * @returns {import('../../types.js').SecretCipher}
 */
export function createSecretCipher({ platform = process.platform, env = process.env, dataDir, execFileSync, warn = () => {} }) {
  /** @type {Record<string, import('../../types.js').SecretCipher>} */
  const built = {};
  const build = {
    'aes-gcm': () => createAesGcmCipher({ keyFile: join(dataDir, 'secret.key') }),
    dpapi: () => createDpapiCipher(execFileSync ? { execFileSync } : {}),
  };
  const forName = (name) => {
    if (!build[name]) return null;
    built[name] ??= build[name]();
    return built[name];
  };
  const forced = env.LEARNISH_SECRET_CIPHER;

  /** @type {import('../../types.js').SecretCipher | null} */
  let chosen = null;
  const choose = () => {
    if (chosen) return chosen;
    if (forced === 'aes-gcm' || forced === 'dpapi') return (chosen = forName(forced));
    if (platform !== 'win32') return (chosen = forName('aes-gcm'));
    const dpapi = forName('dpapi');
    try {
      const probe = 'learnish-self-test';
      if (dpapi.decrypt(dpapi.encrypt(probe)) === probe) return (chosen = dpapi);
      warn('DPAPI no superó su autoprueba: la clave de Anthropic se cifrará con una clave local (AES-256-GCM).');
    } catch (error) {
      warn(`DPAPI no está disponible (${error.message}): la clave de Anthropic se cifrará con una clave local (AES-256-GCM).`);
    }
    return (chosen = forName('aes-gcm'));
  };

  return {
    get name() {
      return choose().name;
    },
    encrypt: (plain) => choose().encrypt(plain),
    decrypt: (stored) => choose().decrypt(stored),
    forName,
  };
}
