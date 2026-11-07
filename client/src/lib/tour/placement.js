/**
 * Geometry of the guided tour (pure): where the explanation card goes and the clip-path that leaves the
 * target visible.
 * @typedef {{ left: number, top: number, width: number, height: number, right: number, bottom: number }} Box
 */

const GAP = 16;
const MARGIN = 16;
const clamp = (value, min, max) => Math.max(min, Math.min(value, Math.max(min, max)));

/**
 * Position of the card (top-left corner, in viewport pixels) next to a target.
 * Rail items get the card on their right; targets in the lower third (the mobile tab bar) get it above;
 * everything else gets it below. The card is always kept inside the viewport.
 * @param {Box|null} target
 * @param {{ width: number, height: number }} card
 * @param {{ width: number, height: number }} viewport
 * @returns {{ side: 'right'|'bottom'|'top'|'center', x: number, y: number }}
 */
export function placeCard(target, card, viewport) {
  const maxX = viewport.width - card.width - MARGIN;
  const maxY = viewport.height - card.height - MARGIN;
  if (!target) return { side: 'center', x: (viewport.width - card.width) / 2, y: (viewport.height - card.height) / 2 };

  const centerX = target.left + target.width / 2;
  const centerY = target.top + target.height / 2;
  const roomRight = viewport.width - target.right - GAP - MARGIN >= card.width;

  if (target.top > viewport.height * 0.66 && target.top - GAP - card.height >= MARGIN) {
    return { side: 'top', x: clamp(centerX - card.width / 2, MARGIN, maxX), y: target.top - GAP - card.height };
  }
  if (roomRight && target.left < viewport.width * 0.4) {
    return { side: 'right', x: target.right + GAP, y: clamp(centerY - card.height / 2, MARGIN, maxY) };
  }
  if (target.bottom + GAP + card.height <= viewport.height - MARGIN) {
    return { side: 'bottom', x: clamp(centerX - card.width / 2, MARGIN, maxX), y: target.bottom + GAP };
  }
  return { side: 'top', x: clamp(centerX - card.width / 2, MARGIN, maxX), y: clamp(target.top - GAP - card.height, MARGIN, maxY) };
}

/**
 * `clip-path` for the scrim: the whole screen minus a padded hole around the target (even-odd rule). Both
 * states have the same number of points, so changing the target animates with a plain CSS transition.
 * @param {Box|null} target
 * @param {number} padding
 */
export function spotlightPolygon(target, padding) {
  const x1 = target ? target.left - padding : 0;
  const y1 = target ? target.top - padding : 0;
  const x2 = target ? target.right + padding : 0;
  const y2 = target ? target.bottom + padding : 0;
  return `polygon(evenodd, 0px 0px, 100% 0px, 100% 100%, 0px 100%, 0px 0px, ${x1}px ${y1}px, ${x1}px ${y2}px, ${x2}px ${y2}px, ${x2}px ${y1}px, ${x1}px ${y1}px)`;
}
