import { describe, expect, it } from 'vitest';
import { safeReturn } from './returnTo.js';

describe('safeReturn', () => {
  it('keeps in-app absolute paths with their query', () => {
    expect(safeReturn('/theory/grammar-conditionals', '/practice')).toBe('/theory/grammar-conditionals');
    expect(safeReturn('/practice?paper=rue', '/x')).toBe('/practice?paper=rue');
  });
  it('rejects external, protocol-relative and malformed targets', () => {
    expect(safeReturn('https://evil.test', '/practice')).toBe('/practice');
    expect(safeReturn('//evil.test', '/practice')).toBe('/practice');
    expect(safeReturn('/\\evil.test', '/practice')).toBe('/practice');
    expect(safeReturn('javascript:alert(1)', '/practice')).toBe('/practice');
    expect(safeReturn(null, '/practice')).toBe('/practice');
    expect(safeReturn('', '/practice')).toBe('/practice');
  });
});
