// The identity cipher: the API key is stored as it is. The real ciphers (DPAPI, AES-256-GCM) are built by
// the composition root and injected into `createSqliteAdapters` (MEJORAS R16).

/** @type {import('../../types.js').SecretCipher} */
export const plainCipher = Object.freeze({
  name: 'plain',
  encrypt: (plain) => plain,
  decrypt: (stored) => stored,
});
