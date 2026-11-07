import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';

// Vitest runs from the client package root.
const source = readFileSync(resolve(globalThis.process.cwd(), 'public/theme-init.js'), 'utf8');

/** Evaluates public/theme-init.js against the jsdom document with the given localStorage contents. */
function runInit(stored) {
  for (const [key, value] of Object.entries(stored)) localStorage.setItem(key, value);
  // The script is a classic IIFE, evaluated exactly as the browser runs it.
  new Function(source)();
}

describe('public/theme-init.js', () => {
  beforeEach(() => {
    const root = document.documentElement;
    for (const attr of ['data-theme', 'data-reading-size', 'data-contrast', 'data-rail']) root.removeAttribute(attr);
    root.classList.remove('rm');
  });

  it('applies nothing when storage is empty', () => {
    runInit({});
    const root = document.documentElement;
    expect(root.hasAttribute('data-theme')).toBe(false);
    expect(root.hasAttribute('data-reading-size')).toBe(false);
    expect(root.hasAttribute('data-contrast')).toBe(false);
    expect(root.hasAttribute('data-rail')).toBe(false);
  });

  it('applies the saved theme, reading size, contrast and rail', () => {
    runInit({ 'learnish.theme': 'dark', 'learnish.readingSize': 'xl', 'learnish.contrast': 'more', 'learnish.rail': 'collapsed' });
    const root = document.documentElement;
    expect(root.getAttribute('data-theme')).toBe('dark');
    expect(root.getAttribute('data-reading-size')).toBe('xl');
    expect(root.getAttribute('data-contrast')).toBe('more');
    expect(root.getAttribute('data-rail')).toBe('collapsed');
  });

  it('puts no attribute for the default reading size m or unknown values', () => {
    runInit({ 'learnish.readingSize': 'm', 'learnish.contrast': 'system' });
    expect(document.documentElement.hasAttribute('data-reading-size')).toBe(false);
    expect(document.documentElement.hasAttribute('data-contrast')).toBe(false);
    runInit({ 'learnish.readingSize': 'huge' });
    expect(document.documentElement.hasAttribute('data-reading-size')).toBe(false);
  });

  it('adds html.rm for the reduced motion preference', () => {
    runInit({ 'learnish.motion': 'reduce' });
    expect(document.documentElement.classList.contains('rm')).toBe(true);
  });

  it('does not throw when storage is blocked', () => {
    const spy = vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    expect(() => new Function(source)()).not.toThrow();
    spy.mockRestore();
  });
});
