// R16 at startup: seal an API key still stored in the clear and purge every trace of it from the database file.
// The two steps fail for different reasons and leave different states, so each one has its own warning.

/** app_kv flag: '1' while old plaintext pages of the key may still be in the database file and the purge must be retried. */
export const KEY_PURGE_FLAG = 'keyPurgePending';

/**
 * Re-seals a plain key (ensureEncrypted), then checkpoints and VACUUMs so the freed pages are overwritten. A failure never
 * stops the app: a failed seal leaves the key as it was (the AI keeps working); a failed purge leaves the key sealed but
 * remembers the purge in app_kv so the next start retries it.
 * @param {{ db: { exec: (sql: string) => unknown }, adapters: { secrets: { ensureEncrypted: () => boolean }, kv: { get: (key: string) => string | null, set: (key: string, value: string) => void } }, log: { warn: (message: string) => void } }} deps
 */
export function sealApiKey({ db, adapters, log }) {
  let sealed = false;
  try {
    sealed = adapters.secrets.ensureEncrypted();
  } catch (error) {
    // A broken cipher (bad secret.key, PowerShell error) must not stop the app: the key stays in the clear and keeps working.
    // A pending purge (keyPurgePending) is deliberately left for a later start: the key is still plain here, so purging now
    // would not remove it from the file. The purge only helps once the seal has worked.
    log.warn(`No he podido cifrar la clave de Anthropic: ${error.message}. Se queda sin cifrar y la IA sigue funcionando; lo volveré a intentar en el próximo arranque.`);
    return;
  }
  const pending = adapters.kv.get(KEY_PURGE_FLAG) === '1';
  if (!sealed && !pending) return;
  try {
    // Mark it first: a crash in the middle of the purge must not forget it.
    if (!pending) adapters.kv.set(KEY_PURGE_FLAG, '1');
    db.exec('PRAGMA wal_checkpoint(TRUNCATE)');
    db.exec('VACUUM');
    db.exec('PRAGMA wal_checkpoint(TRUNCATE)'); // VACUUM goes through the WAL: this writes the clean pages over the old ones
    adapters.kv.set(KEY_PURGE_FLAG, '0');
  } catch (error) {
    log.warn(`La clave de Anthropic ya está cifrada, pero no he podido limpiar los restos antiguos del archivo de datos: ${error.message}. Lo reintentaré en el próximo arranque.`);
  }
}
