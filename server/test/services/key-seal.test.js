import { describe, expect, it } from 'vitest';
import { KEY_PURGE_FLAG, sealApiKey } from '../../src/key-seal.js';

const harness = ({ sealed = false, ensureThrows = false, execThrows = null, flag = null } = {}) => {
  const kv = new Map(flag === null ? [] : [[KEY_PURGE_FLAG, flag]]);
  const calls = [];
  const warnings = [];
  const db = {
    exec(sql) {
      calls.push(sql);
      if (execThrows && sql === execThrows) throw new Error('database is locked');
    },
  };
  const adapters = {
    secrets: {
      ensureEncrypted() {
        if (ensureThrows) throw new Error('secret.key roto');
        return sealed;
      },
    },
    kv: { get: (key) => kv.get(key) ?? null, set: (key, value) => kv.set(key, value) },
  };
  return { db, adapters, kv, calls, warnings, log: { warn: (m) => warnings.push(m) } };
};

describe('sealApiKey', () => {
  it('seals the key, purges the freed pages and leaves the pending flag cleared', () => {
    const h = harness({ sealed: true });
    sealApiKey(h);
    expect(h.calls).toEqual(['PRAGMA wal_checkpoint(TRUNCATE)', 'VACUUM', 'PRAGMA wal_checkpoint(TRUNCATE)']);
    expect(h.kv.get(KEY_PURGE_FLAG)).toBe('0');
    expect(h.warnings).toEqual([]);
  });

  it('does nothing when there is nothing to seal and no purge is pending', () => {
    const h = harness();
    sealApiKey(h);
    expect(h.calls).toEqual([]);
    expect(h.kv.has(KEY_PURGE_FLAG)).toBe(false);
  });

  it('warns that the key stays as it is when sealing fails, and does not purge', () => {
    const h = harness({ ensureThrows: true });
    sealApiKey(h);
    expect(h.calls).toEqual([]);
    expect(h.warnings).toHaveLength(1);
    expect(h.warnings[0]).toContain('secret.key roto');
    expect(h.warnings[0]).toContain('sin cifrar');
    expect(h.warnings[0]).not.toContain('no estará disponible');
    expect(h.kv.has(KEY_PURGE_FLAG)).toBe(false);
  });

  it('warns that the key is sealed but old copies may remain when the purge fails, and keeps the flag for the next start', () => {
    const h = harness({ sealed: true, execThrows: 'VACUUM' });
    sealApiKey(h);
    expect(h.warnings).toHaveLength(1);
    expect(h.warnings[0]).toContain('database is locked');
    expect(h.warnings[0]).toContain('ya está cifrada');
    expect(h.kv.get(KEY_PURGE_FLAG)).toBe('1');
  });

  it('retries a pending purge on the next start even when there is nothing new to seal, then clears the flag', () => {
    const h = harness({ sealed: false, flag: '1' });
    sealApiKey(h);
    expect(h.calls).toContain('VACUUM');
    expect(h.kv.get(KEY_PURGE_FLAG)).toBe('0');
    const again = harness({ flag: '0' });
    sealApiKey(again);
    expect(again.calls).toEqual([]);
  });

  it('keeps the flag when a retried purge fails again', () => {
    const h = harness({ flag: '1', execThrows: 'VACUUM' });
    sealApiKey(h);
    expect(h.kv.get(KEY_PURGE_FLAG)).toBe('1');
    expect(h.warnings).toHaveLength(1);
  });
});
