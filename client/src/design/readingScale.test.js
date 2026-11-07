import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

// Vitest runs from the client package root.
const global = readFileSync(resolve(globalThis.process.cwd(), 'src/design/global.css'), 'utf8');

/** The declaration block of a global class. */
const block = (name) => global.match(new RegExp(`\\.${name}\\s*\\{([^}]*)\\}`))?.[1] ?? '';

describe('English reading classes scale with --reading-scale (R3)', () => {
  it.each(['t-en-body', 't-en-cloze', 't-en-stem', 't-en-option', 't-en-example'])('.%s scales its size and its line height', (name) => {
    const css = block(name);
    expect(css).toContain('var(--reading-scale)');
    // Both the font size and the line height are multiplied.
    expect(css.match(/var\(--reading-scale\)/g)).toHaveLength(2);
  });

  it.each(['t-en-title', 't-en-word', 't-en-rubric'])('.%s does not scale', (name) => {
    expect(block(name)).not.toContain('--reading-scale');
  });
});

describe('focus ring', () => {
  it('uses --focus-width so high contrast can thicken it', () => {
    expect(global).toMatch(/:focus-visible\s*\{[^}]*outline:\s*var\(--focus-width, 2px\) solid var\(--color-focus\)/);
  });
});
