import { existsSync, mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { removeTempDir } from './temp-dir.js';

const denied = (code) => Object.assign(new Error(code), { code });

describe('removeTempDir', () => {
  it('removes a folder with content and tolerates one that is already gone', () => {
    const dir = mkdtempSync(join(tmpdir(), 'learnish-tempdir-'));
    mkdirSync(join(dir, 'inner'));
    writeFileSync(join(dir, 'inner', 'a.txt'), 'a');
    removeTempDir(dir);
    expect(existsSync(dir)).toBe(false);
    expect(() => removeTempDir(dir)).not.toThrow();
  });

  it('retries and then swallows the errors antivirus causes on Windows', () => {
    for (const code of ['EPERM', 'EBUSY', 'ENOTEMPTY']) {
      const remove = vi.fn(() => {
        throw denied(code);
      });
      expect(() => removeTempDir('x', remove)).not.toThrow();
      expect(remove).toHaveBeenCalledWith('x', { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
    }
  });

  it('does not hide other errors', () => {
    expect(() => removeTempDir('x', () => {
      throw denied('EINVAL');
    })).toThrow('EINVAL');
  });
});
