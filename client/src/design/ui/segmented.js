/**
 * Keyboard model of the segmented control (radio group with roving tabindex).
 * `selectedIndex` is -1 when no option matches the value (empty or unknown): the group must still have a
 * tab stop, so the first option takes it.
 */

/**
 * Index of the option that holds `tabIndex = 0`.
 * @param {number} selectedIndex
 * @param {number} count
 */
export function tabStopIndex(selectedIndex, count) {
  if (count === 0) return -1;
  return selectedIndex >= 0 ? selectedIndex : 0;
}

/**
 * Option to select after a key, or -1 when the key does nothing.
 * @param {string} key
 * @param {number} selectedIndex  -1 when nothing is selected
 * @param {number} count
 */
export function nextSegmentIndex(key, selectedIndex, count) {
  if (count === 0) return -1;
  switch (key) {
    case 'ArrowRight':
    case 'ArrowDown':
      return selectedIndex < 0 ? 0 : (selectedIndex + 1) % count;
    case 'ArrowLeft':
    case 'ArrowUp':
      return selectedIndex < 0 ? count - 1 : (selectedIndex - 1 + count) % count;
    case 'Home':
      return 0;
    case 'End':
      return count - 1;
    default:
      return -1;
  }
}
