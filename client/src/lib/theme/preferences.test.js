import { describe, expect, it, vi } from 'vitest';
import {
  CONTRAST_KEY,
  CONTRAST_VALUES,
  MOTION_KEY,
  RAIL_KEY,
  READING_SIZE_KEY,
  READING_SIZE_VALUES,
  THEME_KEY,
  applyContrast,
  applyMotion,
  applyRail,
  applyReadingSize,
  readRailCollapsed,
  writeRailCollapsed,
  applyTheme,
  isReducedMotion,
  readStoredPreference,
  reducedMotionFallback,
  shouldReduceMotion,
  writeStoredPreference,
} from './preferences.js';

describe('reading size (R3)', () => {
  it('sets data-reading-size for s, l and xl and clears it for m', () => {
    const root = document.createElement('html');
    for (const size of ['s', 'l', 'xl']) {
      applyReadingSize(size, root);
      expect(root.getAttribute('data-reading-size')).toBe(size);
    }
    applyReadingSize('m', root);
    expect(root.hasAttribute('data-reading-size')).toBe(false);
  });

  it('ignores unknown sizes', () => {
    const root = document.createElement('html');
    applyReadingSize('xl', root);
    applyReadingSize('huge', root);
    expect(root.hasAttribute('data-reading-size')).toBe(false);
  });

  it('reads the stored value with "m" as fallback', () => {
    expect(readStoredPreference(READING_SIZE_KEY, READING_SIZE_VALUES, 'm')).toBe('m');
    writeStoredPreference(READING_SIZE_KEY, 'xl');
    expect(readStoredPreference(READING_SIZE_KEY, READING_SIZE_VALUES, 'm')).toBe('xl');
    writeStoredPreference(READING_SIZE_KEY, 'giant');
    expect(readStoredPreference(READING_SIZE_KEY, READING_SIZE_VALUES, 'm')).toBe('m');
  });
});

describe('contrast (R5)', () => {
  it('sets data-contrast="more" only for the forced option', () => {
    const root = document.createElement('html');
    applyContrast('more', root);
    expect(root.getAttribute('data-contrast')).toBe('more');
    applyContrast('system', root);
    expect(root.hasAttribute('data-contrast')).toBe(false);
  });

  it('reads the stored value with "system" as fallback', () => {
    expect(readStoredPreference(CONTRAST_KEY, CONTRAST_VALUES, 'system')).toBe('system');
    writeStoredPreference(CONTRAST_KEY, 'more');
    expect(readStoredPreference(CONTRAST_KEY, CONTRAST_VALUES, 'system')).toBe('more');
  });
});

describe('rail preference (R0)', () => {
  it('defaults to expanded and reads the stored value', () => {
    expect(readRailCollapsed()).toBe(false);
    writeRailCollapsed(true);
    expect(localStorage.getItem(RAIL_KEY)).toBe('collapsed');
    expect(readRailCollapsed()).toBe(true);
    writeRailCollapsed(false);
    expect(localStorage.getItem(RAIL_KEY)).toBe('expanded');
    expect(readRailCollapsed()).toBe(false);
  });

  it('applyRail sets data-rail only when collapsed', () => {
    const root = document.createElement('html');
    applyRail(true, root);
    expect(root.getAttribute('data-rail')).toBe('collapsed');
    applyRail(false, root);
    expect(root.hasAttribute('data-rail')).toBe(false);
  });

  it('survives blocked storage', () => {
    const get = vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    expect(readRailCollapsed()).toBe(false);
    get.mockRestore();
    const set = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    expect(() => writeRailCollapsed(true)).not.toThrow();
    set.mockRestore();
  });
});

describe('shouldReduceMotion', () => {
  it('follows the system when the preference is "system"', () => {
    expect(shouldReduceMotion('system', true)).toBe(true);
    expect(shouldReduceMotion('system', false)).toBe(false);
  });
  it('"reduce" always reduces and "full" ignores the system', () => {
    expect(shouldReduceMotion('reduce', false)).toBe(true);
    expect(shouldReduceMotion('full', true)).toBe(false);
  });
  it('treats unknown values like "system"', () => {
    expect(shouldReduceMotion('weird', true)).toBe(true);
    expect(shouldReduceMotion(undefined, false)).toBe(false);
  });
});

describe('applyTheme', () => {
  it('sets data-theme for light and dark and clears it for system', () => {
    const root = document.createElement('html');
    applyTheme('dark', root);
    expect(root.getAttribute('data-theme')).toBe('dark');
    applyTheme('light', root);
    expect(root.getAttribute('data-theme')).toBe('light');
    applyTheme('system', root);
    expect(root.hasAttribute('data-theme')).toBe(false);
  });
  it('ignores garbage values', () => {
    const root = document.createElement('html');
    applyTheme('neon', root);
    expect(root.hasAttribute('data-theme')).toBe(false);
  });
});

describe('applyMotion', () => {
  it('toggles the rm class and reports the result', () => {
    const root = document.createElement('html');
    expect(applyMotion('reduce', false, root)).toBe(true);
    expect(root.classList.contains('rm')).toBe(true);
    expect(applyMotion('full', true, root)).toBe(false);
    expect(root.classList.contains('rm')).toBe(false);
    expect(applyMotion('system', true, root)).toBe(true);
  });
  it('isReducedMotion reads the class on the document element', () => {
    expect(isReducedMotion()).toBe(false);
    document.documentElement.classList.add('rm');
    expect(isReducedMotion()).toBe(true);
  });
});

describe('reducedMotionFallback (no ThemeProvider)', () => {
  const media = (matches) => {
    window.matchMedia = () => ({ matches, addEventListener() {}, removeEventListener() {} });
  };

  it('follows html.rm', () => {
    media(false);
    expect(reducedMotionFallback()).toBe(false);
    document.documentElement.classList.add('rm');
    expect(reducedMotionFallback()).toBe(true);
  });

  it('follows prefers-reduced-motion when the class is missing', () => {
    media(true);
    expect(reducedMotionFallback()).toBe(true);
  });

  it('respects a stored "full" motion preference over the system', () => {
    media(true);
    writeStoredPreference(MOTION_KEY, 'full');
    expect(reducedMotionFallback()).toBe(false);
  });
});

describe('stored preferences', () => {
  it('round-trips through localStorage using the documented keys', () => {
    expect(THEME_KEY).toBe('learnish.theme');
    expect(MOTION_KEY).toBe('learnish.motion');
    writeStoredPreference(THEME_KEY, 'dark');
    expect(readStoredPreference(THEME_KEY, ['system', 'light', 'dark'])).toBe('dark');
  });
  it('falls back for missing or invalid stored values', () => {
    expect(readStoredPreference(THEME_KEY, ['system', 'light', 'dark'])).toBe('system');
    localStorage.setItem(THEME_KEY, 'neon');
    expect(readStoredPreference(THEME_KEY, ['system', 'light', 'dark'])).toBe('system');
  });
  it('never throws when storage is blocked', () => {
    const spy = vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    const setSpy = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    expect(readStoredPreference(THEME_KEY, ['system', 'dark'])).toBe('system');
    expect(() => writeStoredPreference(THEME_KEY, 'dark')).not.toThrow();
    spy.mockRestore();
    setSpy.mockRestore();
  });
});
