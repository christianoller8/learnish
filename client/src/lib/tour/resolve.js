/**
 * Pure helpers of the guided tour engine (MEJORAS R20).
 * @typedef {import('./steps.js').TourStep} TourStep
 * @typedef {TourStep & { selector: string, element: Element }} ResolvedStep
 */

/**
 * Steps whose target exists, with the element found. Missing targets (and invisible ones, when `isVisible` says
 * so) are skipped. On mobile the `mobile` selector is used, falling back to the shared `desktop` one.
 * @param {TourStep[]} steps
 * @param {Pick<Document, 'querySelector'>} doc
 * @param {{ mobile?: boolean, isVisible?: (element: Element) => boolean }} [options]
 * @returns {ResolvedStep[]}
 */
export function resolveTourSteps(steps, doc, { mobile = false, isVisible = () => true } = {}) {
  /** @type {ResolvedStep[]} */
  const resolved = [];
  for (const step of steps) {
    const selector = mobile ? (step.mobile ?? step.desktop) : step.desktop;
    // On mobile a rail selector must not match the hidden rail: only the `mobile` one or a shared target counts.
    if (mobile && !step.mobile && selector.startsWith('[data-nav')) continue;
    const element = doc.querySelector(selector);
    if (!element || !isVisible(element)) continue;
    resolved.push({ ...step, selector, element });
  }
  return resolved;
}

/**
 * Where a step sits in the resolved list.
 * @param {{ id: string }[]} steps
 * @param {string} currentId
 */
export function stepPosition(steps, currentId) {
  if (steps.length === 0) return { index: 0, number: 0, total: 0, isFirst: true, isLast: true };
  const found = steps.findIndex((s) => s.id === currentId);
  const index = found === -1 ? 0 : found;
  return { index, number: index + 1, total: steps.length, isFirst: index === 0, isLast: index === steps.length - 1 };
}
