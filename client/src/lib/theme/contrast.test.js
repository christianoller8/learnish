import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { contrastRatio, parseHex, relativeLuminance } from './contrast.js';

describe('WCAG helpers', () => {
  it('parses short and long hex', () => {
    expect(parseHex('#fff')).toEqual([255, 255, 255]);
    expect(parseHex('#07277D')).toEqual([7, 39, 125]);
    expect(() => parseHex('red')).toThrow();
  });

  it('matches the reference values', () => {
    expect(relativeLuminance('#000000')).toBe(0);
    expect(relativeLuminance('#ffffff')).toBeCloseTo(1, 6);
    expect(contrastRatio('#000000', '#ffffff')).toBeCloseTo(21, 5);
    expect(contrastRatio('#ffffff', '#ffffff')).toBeCloseTo(1, 6);
    // Known pair: #767676 on white is the 4.54:1 threshold grey.
    expect(contrastRatio('#767676', '#ffffff')).toBeCloseTo(4.54, 2);
    expect(contrastRatio('#ffffff', '#767676')).toBeCloseTo(contrastRatio('#767676', '#ffffff'), 10);
  });
});

// Vitest runs from the client package root.
const css = readFileSync(resolve(globalThis.process.cwd(), 'src/design/tokens.css'), 'utf8').replaceAll('\r\n', '\n');

/** Reads `--name: #hex;` declarations from a block of CSS. */
const tokens = (block) => Object.fromEntries([...block.matchAll(/(--[\w-]+):\s*(#[0-9a-fA-F]{3,6})\s*;/g)].map((m) => [m[1], m[2]]));

/** The base theme tokens (first :root block for light, the data-theme="dark" block for dark). */
const lightBase = tokens(css.slice(css.indexOf(':root {\n  color-scheme: light;'), css.indexOf('@media (prefers-color-scheme: dark)')));
const darkBase = tokens(css.slice(css.indexOf(':root[data-theme="dark"] {'), css.indexOf('/* hc:light */')));

// Every high-contrast rule is tagged with a "hc:light" or "hc:dark" CSS comment right before its selector.
const hcBlocks = [...css.matchAll(/\/\* hc:(light|dark) \*\/[^{]*\{([^}]*)\}/g)].map((m) => ({ mode: m[1], tokens: tokens(m[2]) }));

const PAIRS = [
  // [foreground token, background token, minimum]
  ['--color-text-2', '--color-bg', 7],
  ['--color-text-2', '--color-surface-2', 7],
  ['--color-text-3', '--color-bg', 7],
  ['--color-text-3', '--color-surface-2', 7],
  ['--color-line-strong', '--color-bg', 4.5],
  ['--color-line', '--color-bg', 3],
  ['--color-slot', '--color-bg', 3],
  ['--color-focus', '--color-bg', 4.5],
  ['--color-success', '--color-bg', 7],
  ['--color-error', '--color-bg', 7],
  ['--color-warning', '--color-bg', 7],
];

describe.each(['light', 'dark'])('high contrast tokens (%s)', (mode) => {
  const base = mode === 'light' ? lightBase : darkBase;
  const blocks = hcBlocks.filter((b) => b.mode === mode);

  it('has rules for the theme (the same tokens in every selector)', () => {
    expect(blocks.length).toBeGreaterThanOrEqual(2);
    for (const block of blocks) expect(block.tokens).toEqual(blocks[0].tokens);
  });

  it.each(PAIRS)('%s on %s is at least %d:1', (fgName, bgName, min) => {
    const merged = { ...base, ...blocks[0].tokens };
    const fg = merged[fgName];
    const bg = merged[bgName];
    expect(fg, fgName).toBeTruthy();
    expect(contrastRatio(fg, bg), `${fgName} ${fg} on ${bgName} ${bg}`).toBeGreaterThanOrEqual(min);
  });

  it('keeps disabled text readable enough to find (>= 3:1)', () => {
    const merged = { ...base, ...blocks[0].tokens };
    expect(contrastRatio(merged['--color-text-disabled'], merged['--color-bg'])).toBeGreaterThanOrEqual(3);
  });
});
