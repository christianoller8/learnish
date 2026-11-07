import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createAesGcmCipher } from '../../src/adapters/keycipher/aes-gcm.js';
import { createDpapiCipher, dpapiScripts } from '../../src/adapters/keycipher/dpapi.js';
import { createSecretCipher } from '../../src/adapters/keycipher/index.js';

const KEY = 'sk-ant-api03-abcdefghijklmnopqrstuvwxyz-1234';

let dir;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'learnish-keycipher-'));
});
afterEach(() => rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }));

describe('createAesGcmCipher', () => {
  it('round-trips a key and never stores it in the clear', () => {
    const cipher = createAesGcmCipher({ keyFile: join(dir, 'secret.key') });
    const sealed = cipher.encrypt(KEY);
    expect(cipher.name).toBe('aes-gcm');
    expect(sealed).toMatch(/^v1\.[\w-]+\.[\w-]+\.[\w-]+$/);
    expect(sealed).not.toContain(KEY);
    expect(cipher.decrypt(sealed)).toBe(KEY);
  });

  it('uses a fresh IV per encryption', () => {
    const cipher = createAesGcmCipher({ keyFile: join(dir, 'secret.key') });
    expect(cipher.encrypt(KEY)).not.toBe(cipher.encrypt(KEY));
  });

  it('detects tampering with the ciphertext, the tag and the format', () => {
    const cipher = createAesGcmCipher({ keyFile: join(dir, 'secret.key') });
    const [v, iv, tag, body] = cipher.encrypt(KEY).split('.');
    const flip = (s) => (s[0] === 'A' ? 'B' : 'A') + s.slice(1);
    expect(() => cipher.decrypt([v, iv, tag, flip(body)].join('.'))).toThrow();
    expect(() => cipher.decrypt([v, iv, flip(tag), body].join('.'))).toThrow();
    // The first 12 bytes of the real tag are a valid GCM tag length: only a fixed authTagLength rejects them.
    expect(() => cipher.decrypt([v, iv, tag.slice(0, 16), body].join('.'))).toThrow();
    expect(() => cipher.decrypt(`v9.${iv}.${tag}.${body}`)).toThrow(/format/i);
    expect(() => cipher.decrypt('garbage')).toThrow(/format/i);
  });

  it('creates the key file once and reuses it across instances', () => {
    const keyFile = join(dir, 'secret.key');
    const first = createAesGcmCipher({ keyFile });
    const sealed = first.encrypt(KEY);
    expect(existsSync(keyFile)).toBe(true);
    const bytes = readFileSync(keyFile);
    expect(bytes.length).toBe(32);
    expect(createAesGcmCipher({ keyFile }).decrypt(sealed)).toBe(KEY);
    expect(readFileSync(keyFile).equals(bytes)).toBe(true);
  });

  it('refuses a key file of the wrong size instead of overwriting it', () => {
    const keyFile = join(dir, 'secret.key');
    writeFileSync(keyFile, 'short');
    const cipher = createAesGcmCipher({ keyFile });
    expect(() => cipher.encrypt(KEY)).toThrow(/secret\.key/);
    expect(readFileSync(keyFile, 'utf8')).toBe('short');
  });

  it('cannot decrypt without the key file it was sealed with', () => {
    const sealed = createAesGcmCipher({ keyFile: join(dir, 'a.key') }).encrypt(KEY);
    expect(() => createAesGcmCipher({ keyFile: join(dir, 'b.key') }).decrypt(sealed)).toThrow();
  });

  it('does not create the key file on decrypt of a missing key', () => {
    const keyFile = join(dir, 'gone.key');
    expect(() => createAesGcmCipher({ keyFile }).decrypt('v1.AAAA.AAAA.AAAA')).toThrow();
    expect(existsSync(keyFile)).toBe(false);
  });
});

describe('createDpapiCipher with a fake PowerShell', () => {
  const fakeShell = () => {
    const calls = [];
    const execFileSync = vi.fn((file, args, options) => {
      calls.push({ file, args, options });
      const script = Buffer.from(args[args.indexOf('-EncodedCommand') + 1], 'base64').toString('utf16le');
      const input = options.input.trim();
      // Reversible stand-in for ProtectedData: base64 of "sealed:" + the plain bytes.
      if (script.includes('Unprotect')) return `${Buffer.from(Buffer.from(input, 'base64').toString('utf8').replace(/^sealed:/, '')).toString('base64')}\r\n`;
      return `${Buffer.from(`sealed:${Buffer.from(input, 'base64').toString('utf8')}`).toString('base64')}\r\n`;
    });
    return { execFileSync, calls };
  };

  it('sends the key through stdin only, never in args or the environment', () => {
    const { execFileSync, calls } = fakeShell();
    const cipher = createDpapiCipher({ execFileSync });
    const sealed = cipher.encrypt(KEY);
    expect(cipher.name).toBe('dpapi');
    expect(cipher.decrypt(sealed)).toBe(KEY);
    expect(calls).toHaveLength(2);
    for (const { file, args, options } of calls) {
      expect(file).toBe('powershell.exe');
      expect(args).toEqual(expect.arrayContaining(['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-EncodedCommand']));
      expect(JSON.stringify(args)).not.toContain(KEY);
      expect(JSON.stringify(args)).not.toContain(Buffer.from(KEY).toString('base64'));
      expect(options).toMatchObject({ encoding: 'utf8', windowsHide: true, timeout: 20000 });
      expect(JSON.stringify(options.env ?? {})).not.toContain(KEY);
      expect(typeof options.input).toBe('string');
    }
    expect(Buffer.from(calls[0].options.input.trim(), 'base64').toString('utf8')).toBe(KEY);
  });

  it('ships scripts with the entropy and the CurrentUser scope', () => {
    for (const script of Object.values(dpapiScripts)) {
      expect(script).toContain('learnish/anthropic/v1');
      expect(script).toContain('CurrentUser');
      expect(script).toContain('System.Security');
      expect(script).not.toContain(KEY);
    }
  });

  it('surfaces a PowerShell failure', () => {
    const cipher = createDpapiCipher({ execFileSync: () => { throw new Error('boom'); } });
    expect(() => cipher.encrypt(KEY)).toThrow(/boom/);
  });

  it('rejects an empty answer from PowerShell', () => {
    const cipher = createDpapiCipher({ execFileSync: () => '' });
    expect(() => cipher.encrypt(KEY)).toThrow(/empty/i);
  });
});

describe.runIf(process.platform === 'win32')('createDpapiCipher with the real PowerShell', () => {
  it('round-trips a key with DPAPI CurrentUser', () => {
    const cipher = createDpapiCipher();
    const sealed = cipher.encrypt(KEY);
    expect(sealed).not.toContain(KEY);
    expect(cipher.decrypt(sealed)).toBe(KEY);
  }, 60000);
});

describe('createSecretCipher', () => {
  const aesFile = () => join(dir, 'secret.key');

  it('forces aes-gcm', () => {
    const cipher = createSecretCipher({ platform: 'win32', env: { LEARNISH_SECRET_CIPHER: 'aes-gcm' }, dataDir: dir });
    expect(cipher.name).toBe('aes-gcm');
    cipher.encrypt(KEY);
    expect(existsSync(aesFile())).toBe(true);
  });

  it('forces dpapi without a self-test', () => {
    const execFileSync = vi.fn();
    const cipher = createSecretCipher({ platform: 'linux', env: { LEARNISH_SECRET_CIPHER: 'dpapi' }, dataDir: dir, execFileSync });
    expect(cipher.name).toBe('dpapi');
    expect(execFileSync).not.toHaveBeenCalled();
  });

  it('uses aes-gcm outside Windows', () => {
    expect(createSecretCipher({ platform: 'linux', env: {}, dataDir: dir }).name).toBe('aes-gcm');
    expect(createSecretCipher({ platform: 'darwin', env: { LEARNISH_SECRET_CIPHER: 'auto' }, dataDir: dir }).name).toBe('aes-gcm');
  });

  it('prefers dpapi on Windows when the self-test passes', () => {
    // Identity "PowerShell": the self-test round-trips.
    const execFileSync = vi.fn((file, args, options) => `${options.input.trim()}\n`);
    const warn = vi.fn();
    const cipher = createSecretCipher({ platform: 'win32', env: {}, dataDir: dir, execFileSync, warn });
    expect(cipher.name).toBe('dpapi');
    expect(execFileSync).toHaveBeenCalledTimes(2);
    expect(warn).not.toHaveBeenCalled();
  });

  it('falls back to aes-gcm with a warning when the dpapi self-test fails', () => {
    const warn = vi.fn();
    const execFileSync = () => { throw new Error('no powershell'); };
    const cipher = createSecretCipher({ platform: 'win32', env: {}, dataDir: dir, execFileSync, warn });
    expect(cipher.name).toBe('aes-gcm');
    expect(warn).toHaveBeenCalledTimes(1);
    expect(String(warn.mock.calls[0][0])).toMatch(/DPAPI/);
  });

  it('falls back when the self-test round-trip returns something else', () => {
    const warn = vi.fn();
    const execFileSync = () => `${Buffer.from('other').toString('base64')}\n`;
    expect(createSecretCipher({ platform: 'win32', env: {}, dataDir: dir, execFileSync, warn }).name).toBe('aes-gcm');
    expect(warn).toHaveBeenCalled();
  });

  it('is lazy: no self-test until something is sealed or the name is read', () => {
    const execFileSync = vi.fn((file, args, options) => `${options.input.trim()}\n`);
    const cipher = createSecretCipher({ platform: 'win32', env: {}, dataDir: dir, execFileSync });
    expect(cipher.forName('dpapi').name).toBe('dpapi');
    expect(execFileSync).not.toHaveBeenCalled();
    cipher.encrypt(KEY);
    cipher.encrypt(KEY);
    expect(execFileSync).toHaveBeenCalledTimes(4); // the self-test (2 spawns) runs once, then one spawn per seal
  });

  it('opens a DPAPI key with DPAPI even when the self-test fell back to aes-gcm', () => {
    const calls = [];
    let fail = true;
    const execFileSync = (file, args, options) => {
      calls.push(1);
      if (fail) throw new Error('slow powershell');
      return `${options.input.trim()}\n`;
    };
    const cipher = createSecretCipher({ platform: 'win32', env: {}, dataDir: dir, execFileSync, warn: () => {} });
    expect(cipher.name).toBe('aes-gcm');
    fail = false;
    const sealed = cipher.forName('dpapi').encrypt(KEY);
    expect(cipher.forName('dpapi').decrypt(sealed)).toBe(KEY);
    expect(cipher.forName('unknown')).toBeNull();
  });
});
