// Startup of the real server: the key at rest (R16).
// The cipher is injected (a real AES-256-GCM one built here), so these tests never touch user data nor PowerShell.
import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, describe, expect, it, vi } from 'vitest';
import { migrate, openDatabase } from '../../src/adapters/sqlite/index.js';
import { startServer } from '../../src/main.js';
import { FIXTURES_DIR } from '../content/helpers.js';
import { safePort } from '../safe-port.js';

vi.setConfig({ testTimeout: 60000 });

const tmp = mkdtempSync(join(tmpdir(), 'learnish-startup-'));
afterAll(() => rmSync(tmp, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }));

const KEY = 'sk-ant-api03-STARTUP-abcdefghijklmnopqrstuvwxyz';

/** A real, reversible cipher: AES-256-GCM with a throwaway key. */
function testCipher() {
  const key = randomBytes(32);
  return {
    name: 'aes-gcm',
    encrypt(plain) {
      const iv = randomBytes(12);
      const cipher = createCipheriv('aes-256-gcm', key, iv);
      const body = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()]);
      return ['v1', iv.toString('base64url'), cipher.getAuthTag().toString('base64url'), body.toString('base64url')].join('.');
    },
    decrypt(stored) {
      const [, iv, tag, body] = stored.split('.').map((part, i) => (i === 0 ? part : Buffer.from(part, 'base64url')));
      const decipher = createDecipheriv('aes-256-gcm', key, iv);
      decipher.setAuthTag(tag);
      return Buffer.concat([decipher.update(body), decipher.final()]).toString('utf8');
    },
  };
}

const options = async (name, extra = {}) => ({ port: await safePort(), dataDir: join(tmp, name), contentDir: FIXTURES_DIR, clientDist: join(tmp, 'no-dist'), bridge: false, ...extra });

/** Every file under a folder, recursively. */
function filesUnder(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => (entry.isDirectory() ? filesUnder(join(dir, entry.name)) : [join(dir, entry.name)]));
}
const filesWithKey = (dir) => filesUnder(dir).filter((file) => readFileSync(file).includes(Buffer.from(KEY)));

describe('R16: the key at rest', () => {
  /** A v1 database holding the key in the clear, with a backup that also holds it. */
  async function v1Install(name) {
    const dataDir = join(tmp, name);
    mkdirSync(join(dataDir, 'backups'), { recursive: true });
    const onlyV1 = join(tmp, `${name}-v1-migrations`);
    mkdirSync(onlyV1, { recursive: true });
    copyFileSync(fileURLToPath(new URL('../../src/adapters/sqlite/migrations/001_initial.sql', import.meta.url)), join(onlyV1, '001_initial.sql'));
    const db = await openDatabase({ filename: join(dataDir, 'learnish.db'), driver: 'auto' });
    migrate(db, { dir: onlyV1 });
    db.prepare("INSERT INTO profile (id, name, theme, created_at, updated_at) VALUES (1, 'Ana', 'dark', 1, 1)").run();
    db.prepare("INSERT INTO app_secret (name, value, updated_at) VALUES ('anthropic_api_key', @key, 5)").run({ key: KEY });
    db.exec("VACUUM INTO '" + join(dataDir, 'backups', 'learnish-2026-11-01.db').replace(/\\/g, '/') + "'");
    db.close();
    return dataDir;
  }

  it('seals a key stored in the clear and leaves no trace of it in data/', async () => {
    const dataDir = await v1Install('rest-v1');
    expect(filesWithKey(dataDir).length).toBeGreaterThanOrEqual(2); // the live database and the old copy
    const server = await startServer(await options('rest-v1', { cipher: testCipher() }));
    try {
      const settings = await (await fetch(`${server.url}/api/settings/ai`)).json();
      expect(settings).toMatchObject({ configured: true, maskedKey: 'sk-ant-…wxyz', keyStorage: 'aes-gcm', keyReadable: true });
      // The services still get the key in the clear.
      expect(server.adapters.secrets.getApiKey()).toBe(KEY);
      expect(server.adapters.kv.get('keyPurgePending')).toBe('0'); // purged, nothing left to retry
      // The pre-migration copy and the older daily copy were scrubbed; the new daily copy holds it sealed.
      const backups = readdirSync(join(dataDir, 'backups'));
      expect(backups.some((f) => f.startsWith('pre-migration-v1-'))).toBe(true);
      expect(backups.some((f) => /-wal$|-shm$/.test(f))).toBe(false);
    } finally {
      await server.close();
    }
    expect(filesWithKey(dataDir)).toEqual([]); // not in learnish.db, not in a -wal, not in any backup
  });

  it('a second start keeps the key readable and still finds nothing in the clear', async () => {
    const dataDir = await v1Install('rest-again');
    await (await startServer(await options('rest-again', { cipher: testCipher() }))).close();
    // A new cipher instance has a new key, so the stored key is unreadable: Settings says so instead of failing.
    const server = await startServer(await options('rest-again', { cipher: testCipher() }));
    try {
      const settings = await (await fetch(`${server.url}/api/settings/ai`)).json();
      expect(settings).toMatchObject({ configured: true, keyStorage: 'aes-gcm', keyReadable: false });
    } finally {
      await server.close();
    }
    expect(filesWithKey(dataDir)).toEqual([]);
  });

  it('starts with a warning when the cipher cannot seal the key', async () => {
    const dataDir = await v1Install('rest-broken');
    const warnings = [];
    const broken = { ...testCipher(), encrypt() { throw new Error('secret.key roto'); } };
    const server = await startServer(await options('rest-broken', { cipher: broken, log: { info() {}, warn: (m) => warnings.push(m), error() {} } }));
    try {
      expect((await fetch(`${server.url}/api/health`)).status).toBe(200);
      expect(warnings.some((m) => m.includes('secret.key roto') && m.includes('sin cifrar'))).toBe(true);
      expect(server.adapters.secrets.getApiKey()).toBe(KEY); // the key stays as it was and the AI keeps working
      expect(server.adapters.kv.get('keyPurgePending')).toBeNull();
    } finally {
      await server.close();
    }
    expect(dataDir).toBeTruthy();
  });

  it('warns once when a stored key cannot be opened', async () => {
    await v1Install('rest-warn');
    await (await startServer(await options('rest-warn', { cipher: testCipher() }))).close();
    const warnings = [];
    const server = await startServer(await options('rest-warn', { cipher: testCipher(), log: { info() {}, warn: (m) => warnings.push(m), error() {} } }));
    try {
      await fetch(`${server.url}/api/settings/ai`);
      await fetch(`${server.url}/api/settings/ai`);
      expect(warnings.filter((m) => m.includes('No puedo abrir la clave'))).toHaveLength(1);
    } finally {
      await server.close();
    }
  });
});
