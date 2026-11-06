// Shared helpers of the contract suites (ARCHITECTURE §10.1).
//
// Every suite exports `run<Port>Contract(label, makeAdapters)`. `makeAdapters()` returns a fresh, empty
// set `{ adapters, clock, close? }` that already holds the fixture content of `server/test/fixtures/content`
// (use `seedFixtureContent(adapters)`). `close()` is optional and runs after each test.
// Suites only call `clock.now()` and `clock.today()`; they pass every other timestamp explicitly.
import { fileURLToPath } from 'node:url';
import { afterEach, describe } from 'vitest';
import { projectContent, readContentDir, validateContent } from '../../src/content-schema/index.js';

export const FIXTURE_CONTENT_DIR = fileURLToPath(new URL('../fixtures/content/', import.meta.url));

let cachedBundle = null;

/** The ContentBundle projected from the fixtures (fresh deep copy each call). */
export function fixtureBundle() {
  if (!cachedBundle) {
    const { files } = readContentDir(FIXTURE_CONTENT_DIR);
    const { valid, errors } = validateContent(files);
    if (errors.length > 0) throw new Error(`The content fixtures are not valid: ${errors[0].file} ${errors[0].message}`);
    cachedBundle = projectContent(valid);
  }
  return structuredClone(cachedBundle);
}

/** Loads the fixture content into `adapters.content`. */
export function seedFixtureContent(adapters) {
  adapters.content.replaceAll(fixtureBundle(), { hash: 'fixture-hash', loadedAt: 1_700_000_000_000 });
}

/** A ContentBundle with no records. */
export function emptyBundle() {
  return { tasks: [], questions: [], theory: [], decks: [], cards: [], exams: [], searchDocs: [] };
}

/**
 * Registers a `describe` whose tests get a fresh set of adapters each, closing it afterwards.
 * @param {string} title
 * @param {() => { adapters: any, clock: any, close?: () => void }} makeAdapters
 * @param {(use: () => { adapters: any, clock: any }) => void} define  receives a function that builds the set
 */
export function contractSuite(title, makeAdapters, define) {
  describe(title, () => {
    const open = [];
    const use = () => {
      const made = makeAdapters();
      open.push(made);
      return made;
    };
    afterEach(() => {
      while (open.length) open.pop().close?.();
    });
    define(use);
  });
}

/** Passes a fixed set of YYYY-MM-DD strings, handy for day-range tests. */
export const day = (n) => `2026-10-${String(n).padStart(2, '0')}`;
