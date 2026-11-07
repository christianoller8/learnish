import { describe, expect, it } from 'vitest';
import { shouldHandleRailShortcut } from './railShortcut.js';

const key = (init = {}) => ({ key: '[', ctrlKey: false, altKey: false, metaKey: false, shiftKey: false, target: document.body, ...init });
const ctx = (extra = {}) => ({ focusLayout: false, wide: true, dialogOpen: false, ...extra });

describe('shouldHandleRailShortcut', () => {
  it('handles a plain [', () => {
    expect(shouldHandleRailShortcut(key(), ctx())).toBe(true);
  });

  it('handles AltGr, which the browser reports as Ctrl+Alt (Spanish keyboard)', () => {
    expect(shouldHandleRailShortcut(key({ ctrlKey: true, altKey: true }), ctx())).toBe(true);
  });

  it('ignores other keys', () => {
    expect(shouldHandleRailShortcut(key({ key: ']' }), ctx())).toBe(false);
    expect(shouldHandleRailShortcut(key({ key: 'k' }), ctx())).toBe(false);
  });

  it('ignores Meta combinations and a lone Ctrl or Alt', () => {
    expect(shouldHandleRailShortcut(key({ metaKey: true }), ctx())).toBe(false);
    expect(shouldHandleRailShortcut(key({ metaKey: true, ctrlKey: true, altKey: true }), ctx())).toBe(false);
    expect(shouldHandleRailShortcut(key({ ctrlKey: true }), ctx())).toBe(false);
    expect(shouldHandleRailShortcut(key({ altKey: true }), ctx())).toBe(false);
  });

  it.each(['input', 'textarea', 'select'])('ignores focus in a %s', (tag) => {
    expect(shouldHandleRailShortcut(key({ target: document.createElement(tag) }), ctx())).toBe(false);
  });

  it('ignores focus in a contenteditable element', () => {
    const div = document.createElement('div');
    Object.defineProperty(div, 'isContentEditable', { value: true });
    expect(shouldHandleRailShortcut(key({ target: div }), ctx())).toBe(false);
  });

  it('ignores an open dialog', () => {
    expect(shouldHandleRailShortcut(key(), ctx({ dialogOpen: true }))).toBe(false);
  });

  it('does nothing in the focus layout or below 1280 px', () => {
    expect(shouldHandleRailShortcut(key(), ctx({ focusLayout: true }))).toBe(false);
    expect(shouldHandleRailShortcut(key(), ctx({ wide: false }))).toBe(false);
  });
});
