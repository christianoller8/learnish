import { projectContent } from '../../src/content-schema/project.js';
import { validateContent } from '../../src/content-schema/validate.js';
import { FIXTURES_DIR } from '../content/helpers.js';
import { readContentDir } from '../../src/content-schema/read-dir.js';
import { FakeClock } from './clock.js';
import { createFakeAi, createFakeErrorLog, createFakeStorage } from './io.js';
import { createRepositories, createState } from './repositories.js';

export { FakeClock, createFakeAi, createFakeErrorLog, createFakeStorage };

let fixtureBundle = null;

/** ContentBundle projected from the fixtures (computed once). */
export function fixtureContentBundle() {
  if (!fixtureBundle) {
    const { files } = readContentDir(FIXTURES_DIR);
    fixtureBundle = projectContent(validateContent(files).valid);
  }
  return structuredClone(fixtureBundle);
}

/**
 * Same shape as `createSqliteAdapters(db, { clock })`, plus the asynchronous ports.
 * @param {{ clock?: FakeClock, withContent?: boolean, cipher?: object }} [options]
 * @returns {{ adapters: object, clock: FakeClock, storage: object, errorLog: object, ai: object, state: object }}
 */
export function createFakeAdapters({ clock = new FakeClock(), withContent = true, cipher } = {}) {
  const state = createState();
  const adapters = createRepositories(state, clock, cipher ? { cipher } : {});
  if (withContent) adapters.content.replaceAll(fixtureContentBundle(), { hash: 'fixtures', loadedAt: clock.now() });
  return {
    adapters,
    clock,
    storage: createFakeStorage(),
    errorLog: createFakeErrorLog(),
    ai: createFakeAi(),
    state,
    /** The same state seen through repositories built with another cipher (a later start of the app). */
    reopen: (options = {}) => createRepositories(state, clock, options),
    /** What is stored for the API key. */
    peekSecret: () => (state.secret ? { value: state.secret.value, cipher: state.secret.cipher, last4: state.secret.last4 } : null),
  };
}
