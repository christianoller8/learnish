// Runs the contract suites written by DB (server/test/contracts/<port>.contract.js) against the
// in-memory fakes. A suite that does not exist yet is skipped; all of them are enabled on integration.
import { existsSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { describe, expect, it } from 'vitest';
import { ASYNC_PORT_KEYS, PORT_METHODS, SYNC_ADAPTER_KEYS } from '../../src/ports/index.js';
import { createFakeAdapters } from './index.js';

const CONTRACTS_DIR = join(dirname(fileURLToPath(import.meta.url)), '..', 'contracts');

describe('fakes: shape of the ports', () => {
  const fake = createFakeAdapters();

  it('has every synchronous repository with all its methods', () => {
    for (const key of SYNC_ADAPTER_KEYS) {
      for (const method of PORT_METHODS[key]) expect(typeof fake.adapters[key][method], `${key}.${method}`).toBe('function');
    }
  });

  it('has every asynchronous port with all its methods', () => {
    for (const key of ASYNC_PORT_KEYS) {
      for (const method of PORT_METHODS[key]) expect(typeof fake[key][method], `${key}.${method}`).toBe('function');
    }
  });

  it('starts with the fixtures loaded', () => {
    expect(fake.adapters.content.getMeta().counts.tasks).toBe(37);
  });
});

const suiteFiles = existsSync(CONTRACTS_DIR) ? readdirSync(CONTRACTS_DIR).filter((f) => f.endsWith('.contract.js')).sort() : [];
const suites = await Promise.all(suiteFiles.map(async (file) => ({ file, module: await import(pathToFileURL(join(CONTRACTS_DIR, file)).href) })));

const makeAdapters = (options = {}) => {
  const { adapters, clock, reopen, peekSecret } = createFakeAdapters({ cipher: options.cipher });
  return { adapters, clock, reopen, peekSecret };
};

describe('fakes: contract suites of DB', () => {
  if (suites.length === 0) it.skip('no contract suites yet', () => {});
  for (const { file, module } of suites) {
    const run = Object.entries(module).find(([name]) => /^run\w+Contract$/.test(name))?.[1];
    if (run) run('fake', makeAdapters);
    else it.skip(`${file} exports no run...Contract function`, () => {});
  }
});
