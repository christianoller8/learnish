// Chooses the cipher that protects the API key at rest (MEJORAS R16).
import { join } from 'node:path';
import { createAesGcmCipher } from './aes-gcm.js';
import { createDpapiCipher } from './dpapi.js';

export { createAesGcmCipher, createDpapiCipher };

/**
 * `LEARNISH_SECRET_CIPHER=dpapi|aes-gcm` forces one. Otherwise Windows tries DPAPI behind an encrypt/decrypt
 * self-test and falls back to AES-256-GCM with a warning; every other system uses AES-256-GCM.
 * @param {{ platform?: string, env?: Record<string, string|undefined>, dataDir: string, execFileSync?: Function, warn?: (message: string) => void }} options
 * @returns {import('../../types.js').SecretCipher}
 */
export function createSecretCipher({ platform = process.platform, env = process.env, dataDir, execFileSync, warn = () => {} }) {
  const aes = () => createAesGcmCipher({ keyFile: join(dataDir, 'secret.key') });
  const dpapi = () => createDpapiCipher(execFileSync ? { execFileSync } : {});
  const forced = env.LEARNISH_SECRET_CIPHER;

  if (forced === 'aes-gcm') return aes();
  if (forced === 'dpapi') return dpapi();
  if (platform !== 'win32') return aes();

  const cipher = dpapi();
  try {
    const probe = 'learnish-self-test';
    if (cipher.decrypt(cipher.encrypt(probe)) === probe) return cipher;
    warn('DPAPI no superó su autoprueba: la clave de Anthropic se cifrará con una clave local (AES-256-GCM).');
  } catch (error) {
    warn(`DPAPI no está disponible (${error.message}): la clave de Anthropic se cifrará con una clave local (AES-256-GCM).`);
  }
  return aes();
}
