import { createContext, useContext } from 'react';

/**
 * Command palette open state. `AppShell` provides it; any component can open the palette:
 * `const { openPalette } = usePalette()`.
 */
export const PaletteContext = createContext({ open: false, openPalette: () => {}, closePalette: () => {}, openShortcuts: () => {} });

export function usePalette() {
  return useContext(PaletteContext);
}

/**
 * True when keyboard focus is in a field where single-letter shortcuts must not fire.
 * @param {EventTarget|null} target
 */
export function isEditable(target) {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable;
}
