import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createClientErrorLog, createRecordingStorage } from '../../src/adapters/storage/index.js';

let root;
beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'learnish-storage-'));
});
afterEach(() => {
  rmSync(root, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
});

const collect = async (stream) => {
  const chunks = [];
  for await (const chunk of stream) chunks.push(chunk);
  return Buffer.concat(chunks);
};

describe('createRecordingStorage', () => {
  const data = Buffer.from('0123456789abcdef');

  it('saves a recording as <id>.<ext> and reports its size', async () => {
    const storage = createRecordingStorage({ dir: join(root, 'recordings') });
    expect(await storage.save({ id: 12, ext: 'webm', data })).toEqual({ fileName: '12.webm', sizeBytes: 16 });
    expect(readFileSync(join(root, 'recordings', '12.webm'))).toEqual(data);
    expect(readdirSync(join(root, 'recordings'))).toEqual(['12.webm']);
  });

  it('overwrites a file with the same id', async () => {
    const storage = createRecordingStorage({ dir: root });
    await storage.save({ id: 1, ext: 'ogg', data });
    await storage.save({ id: 1, ext: 'ogg', data: Buffer.from('xy') });
    expect(await storage.stat('1.ogg')).toEqual({ size: 2 });
  });

  it('stats an existing file and returns null for a missing one', async () => {
    const storage = createRecordingStorage({ dir: root });
    await storage.save({ id: 3, ext: 'm4a', data });
    expect(await storage.stat('3.m4a')).toEqual({ size: 16 });
    expect(await storage.stat('4.m4a')).toBeNull();
  });

  it('reads the whole file as a stream', async () => {
    const storage = createRecordingStorage({ dir: root });
    await storage.save({ id: 3, ext: 'webm', data });
    expect(await collect(storage.createReadStream('3.webm'))).toEqual(data);
  });

  it('reads a byte range, inclusive at both ends', async () => {
    const storage = createRecordingStorage({ dir: root });
    await storage.save({ id: 3, ext: 'webm', data });
    expect((await collect(storage.createReadStream('3.webm', { start: 4, end: 9 }))).toString()).toBe('456789');
    expect((await collect(storage.createReadStream('3.webm', { start: 0, end: 0 }))).toString()).toBe('0');
    expect((await collect(storage.createReadStream('3.webm', { start: 10, end: 15 }))).toString()).toBe('abcdef');
  });

  it('removes a file and tolerates a missing one', async () => {
    const storage = createRecordingStorage({ dir: root });
    await storage.save({ id: 5, ext: 'webm', data });
    await storage.remove('5.webm');
    expect(await storage.stat('5.webm')).toBeNull();
    await expect(storage.remove('5.webm')).resolves.toBeUndefined();
  });

  it('creates the folder when it does not exist', async () => {
    const storage = createRecordingStorage({ dir: join(root, 'a', 'b') });
    await expect(storage.save({ id: 1, ext: 'webm', data })).resolves.toMatchObject({ fileName: '1.webm' });
  });

  it('rejects ids and extensions that could build an unsafe path', async () => {
    const storage = createRecordingStorage({ dir: root });
    await expect(storage.save({ id: '../x', ext: 'webm', data })).rejects.toThrow();
    await expect(storage.save({ id: 0, ext: 'webm', data })).rejects.toThrow();
    await expect(storage.save({ id: 1.5, ext: 'webm', data })).rejects.toThrow();
    await expect(storage.save({ id: 1, ext: 'exe', data })).rejects.toThrow();
    await expect(storage.save({ id: 1, ext: '../webm', data })).rejects.toThrow();
    expect(readdirSync(root)).toEqual([]);
  });

  it.each(['../secret.webm', '..\\secret.webm', 'a/b.webm', '1.webm/..', '1.exe', '', 'x.webm', '/etc/passwd'])('refuses the file name %j', async (name) => {
    const storage = createRecordingStorage({ dir: root });
    writeFileSync(join(root, 'secret.webm'), 'top secret');
    expect(await storage.stat(name)).toBeNull();
    expect(() => storage.createReadStream(name)).toThrow();
    await expect(storage.remove(name)).rejects.toThrow();
    expect(readFileSync(join(root, 'secret.webm'), 'utf8')).toBe('top secret');
  });

  it('leaves no temporary files behind', async () => {
    const storage = createRecordingStorage({ dir: root });
    await storage.save({ id: 1, ext: 'webm', data });
    expect(readdirSync(root)).toEqual(['1.webm']);
  });
});

describe('createClientErrorLog', () => {
  const read = (name = 'client-errors.log') => readFileSync(join(root, name), 'utf8').trim().split('\n').map((line) => JSON.parse(line));

  it('appends one JSON line per entry', async () => {
    const log = createClientErrorLog({ dir: join(root, 'logs') });
    await log.append({ message: 'boom', stack: 'at x', route: '/practice', at: Date.UTC(2026, 10, 5, 12, 0, 0) });
    await log.append({ message: 'second', at: Date.UTC(2026, 10, 5, 12, 0, 1) });
    const lines = readFileSync(join(root, 'logs', 'client-errors.log'), 'utf8').trim().split('\n').map((line) => JSON.parse(line));
    expect(lines).toEqual([
      { at: '2026-11-05T12:00:00.000Z', message: 'boom', stack: 'at x', route: '/practice' },
      { at: '2026-11-05T12:00:01.000Z', message: 'second' },
    ]);
  });

  it('keeps multi-line messages on a single line', async () => {
    const log = createClientErrorLog({ dir: root });
    await log.append({ message: 'a\nb\r\nc', at: 0 });
    expect(read()).toHaveLength(1);
    expect(read()[0].message).toBe('a\nb\r\nc');
  });

  it('truncates very long messages and stacks', async () => {
    const log = createClientErrorLog({ dir: root });
    await log.append({ message: 'm'.repeat(5000), stack: 's'.repeat(20000), route: 'r'.repeat(1000), at: 0 });
    const [entry] = read();
    expect(entry.message.length).toBeLessThanOrEqual(1000);
    expect(entry.stack.length).toBeLessThanOrEqual(4000);
    expect(entry.route.length).toBeLessThanOrEqual(200);
  });

  it('serialises concurrent appends without mixing lines', async () => {
    const log = createClientErrorLog({ dir: root });
    await Promise.all(Array.from({ length: 50 }, (_, i) => log.append({ message: `m${i}`, at: i })));
    expect(read().map((e) => e.message)).toEqual(Array.from({ length: 50 }, (_, i) => `m${i}`));
  });

  it('rotates at 1 MB and keeps 3 files in total', async () => {
    const log = createClientErrorLog({ dir: root, maxBytes: 2000 });
    const entry = (n) => ({ message: `entry-${n}-${'x'.repeat(300)}`, at: n });
    for (let n = 0; n < 40; n += 1) await log.append(entry(n));
    expect(readdirSync(root).sort()).toEqual(['client-errors.1.log', 'client-errors.2.log', 'client-errors.log']);
    const newest = read();
    const previous = read('client-errors.1.log');
    const oldest = read('client-errors.2.log');
    expect(newest.at(-1).message).toContain('entry-39-');
    expect(Date.parse(previous.at(-1).at)).toBeLessThan(Date.parse(newest[0].at));
    expect(Date.parse(oldest.at(-1).at)).toBeLessThan(Date.parse(previous[0].at));
    expect(oldest.length).toBeGreaterThan(0);
    for (const name of readdirSync(root)) expect(readFileSync(join(root, name)).length).toBeLessThanOrEqual(2000 + 800);
  });

  it('uses 1 MB as the default rotation size', async () => {
    const log = createClientErrorLog({ dir: root });
    writeFileSync(join(root, 'client-errors.log'), 'x'.repeat(1024 * 1024));
    await log.append({ message: 'after', at: 0 });
    expect(readdirSync(root).sort()).toEqual(['client-errors.1.log', 'client-errors.log']);
    expect(read()).toHaveLength(1);
  });

  it('never throws on a malformed entry', async () => {
    const log = createClientErrorLog({ dir: root });
    await expect(log.append({})).resolves.toBeUndefined();
    await expect(log.append({ message: 42, stack: null, route: undefined, at: 'nope' })).resolves.toBeUndefined();
    expect(read()).toHaveLength(2);
  });
});

describe('storage modules', () => {
  it('exports the factories used by the composition root', () => {
    expect(typeof createRecordingStorage).toBe('function');
    expect(typeof createClientErrorLog).toBe('function');
  });
});
