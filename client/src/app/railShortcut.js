import { isEditable } from './palette.js';

/**
 * Whether a keydown should toggle the rail (the `[` shortcut, MEJORAS R0).
 * - AltGr: the Spanish keyboard types `[` with AltGr, which the browser reports as `ctrlKey && altKey`.
 * - Never inside a text field, with a modal dialog open, in the focus layout or below 1280 px.
 * @param {Pick<KeyboardEvent, 'key'|'ctrlKey'|'altKey'|'metaKey'|'target'>} event
 * @param {{ focusLayout: boolean, wide: boolean, dialogOpen: boolean }} ctx
 */
export function shouldHandleRailShortcut(event, { focusLayout, wide, dialogOpen }) {
  if (event.key !== '[') return false;
  if (event.metaKey) return false;
  const altGr = event.ctrlKey && event.altKey;
  if ((event.ctrlKey || event.altKey) && !altGr) return false;
  if (isEditable(event.target)) return false;
  if (dialogOpen || focusLayout || !wide) return false;
  return true;
}
