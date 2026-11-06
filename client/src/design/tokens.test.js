import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

// Vitest runs from the client package root.
const css = readFileSync(resolve(globalThis.process.cwd(), 'src/design/tokens.css'), 'utf8');

describe('reading scale token (R3)', () => {
  it('defaults to 1 on :root', () => {
    expect(css).toMatch(/:root\s*\{\s*--reading-scale:\s*1;\s*\}/);
  });

  it.each([
    ['s', '0.889'],
    ['l', '1.111'],
    ['xl', '1.222'],
  ])('sets %s to %s', (size, scale) => {
    expect(css).toMatch(new RegExp(`:root\\[data-reading-size="${size}"\\]\\s*\\{\\s*--reading-scale:\\s*${scale.replace('.', '\\.')};\\s*\\}`));
  });

  it('has no entry for the default size m', () => {
    expect(css).not.toContain('data-reading-size="m"');
  });
});
