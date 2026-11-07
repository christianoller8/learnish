// AES-256-GCM cipher for the API key (MEJORAS R16). The 32-byte key lives next to the database in `data/secret.key`.
import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';

const VERSION = 'v1';
const KEY_BYTES = 32;
const IV_BYTES = 12;
// Fixed tag length: without it GCM would accept a truncated tag and check fewer bytes.
const TAG = { authTagLength: 16 };

const b64 = (buffer) => buffer.toString('base64url');

/**
 * @param {{ keyFile: string }} options
 * @returns {import('../../types.js').SecretCipher}
 */
export function createAesGcmCipher({ keyFile }) {
  /** @type {Buffer | null} */
  let key = null;

  const readKey = () => {
    const bytes = readFileSync(keyFile);
    if (bytes.length !== KEY_BYTES) throw new Error(`${keyFile} no tiene el tamaño esperado (secret.key debe medir ${KEY_BYTES} bytes)`);
    return bytes;
  };

  const loadKey = ({ create }) => {
    if (key) return key;
    if (!existsSync(keyFile)) {
      if (!create) throw new Error(`Falta la clave local ${keyFile}`);
      mkdirSync(dirname(keyFile), { recursive: true });
      try {
        writeFileSync(keyFile, randomBytes(KEY_BYTES), { flag: 'wx', mode: 0o600 });
      } catch (error) {
        if (error.code !== 'EEXIST') throw error;
      }
    }
    key = readKey();
    return key;
  };

  return {
    name: 'aes-gcm',
    encrypt(plain) {
      const iv = randomBytes(IV_BYTES);
      const cipher = createCipheriv('aes-256-gcm', loadKey({ create: true }), iv, TAG);
      const body = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()]);
      return [VERSION, b64(iv), b64(cipher.getAuthTag()), b64(body)].join('.');
    },
    decrypt(stored) {
      const parts = String(stored).split('.');
      if (parts.length !== 4 || parts[0] !== VERSION) throw new Error('Formato de clave cifrada no reconocido');
      const [, iv, tag, body] = parts.map((part, i) => (i === 0 ? part : Buffer.from(part, 'base64url')));
      if (iv.length !== IV_BYTES) throw new Error('Formato de clave cifrada no reconocido (format)');
      const decipher = createDecipheriv('aes-256-gcm', loadKey({ create: false }), iv, TAG);
      decipher.setAuthTag(tag);
      return Buffer.concat([decipher.update(body), decipher.final()]).toString('utf8');
    },
  };
}
