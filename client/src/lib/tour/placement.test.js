import { describe, expect, it } from 'vitest';
import { placeCard, spotlightPolygon } from './placement.js';

const viewport = { width: 1440, height: 900 };
const card = { width: 340, height: 180 };
const rect = (left, top, width, height) => ({ left, top, width, height, right: left + width, bottom: top + height });

describe('placeCard', () => {
  it('puts the card to the right of a rail item, centred on it', () => {
    const place = placeCard(rect(12, 300, 208, 40), card, viewport);
    expect(place.side).toBe('right');
    expect(place.x).toBe(220 + 16);
    expect(place.y).toBe(300 + 20 - 90);
  });

  it('puts the card below a top bar target, centred and clamped inside the viewport', () => {
    const place = placeCard(rect(1300, 12, 120, 40), card, viewport);
    expect(place.side).toBe('bottom');
    expect(place.y).toBe(52 + 16);
    expect(place.x).toBe(1440 - 340 - 16);
  });

  it('puts the card above a target near the bottom (mobile tab bar)', () => {
    const mobile = { width: 375, height: 812 };
    const place = placeCard(rect(75, 740, 75, 56), { width: 343, height: 200 }, mobile);
    expect(place.side).toBe('top');
    expect(place.y).toBe(740 - 16 - 200);
    expect(place.x).toBe(16);
  });

  it('keeps the card inside the viewport vertically for rail items near the edges', () => {
    const high = placeCard(rect(12, 4, 208, 40), card, viewport);
    expect(high.y).toBeGreaterThanOrEqual(16);
    const low = placeCard(rect(12, 700, 208, 40), card, viewport);
    expect(low.y + card.height).toBeLessThanOrEqual(900 - 16);
  });

  it('falls back to bottom when there is no room on the right', () => {
    const narrow = { width: 400, height: 900 };
    const place = placeCard(rect(100, 300, 250, 40), card, narrow);
    expect(place.side).toBe('bottom');
  });

  it('centres the card when there is no target rect', () => {
    const place = placeCard(null, card, viewport);
    expect(place).toEqual({ side: 'center', x: (1440 - 340) / 2, y: (900 - 180) / 2 });
  });
});

describe('spotlightPolygon', () => {
  it('cuts a padded hole out of the full screen with the even-odd rule', () => {
    const polygon = spotlightPolygon(rect(100, 200, 80, 40), 6);
    expect(polygon).toBe('polygon(evenodd, 0px 0px, 100% 0px, 100% 100%, 0px 100%, 0px 0px, 94px 194px, 94px 246px, 186px 246px, 186px 194px, 94px 194px)');
  });

  it('is a fully covering polygon with a zero-size hole when there is no target', () => {
    expect(spotlightPolygon(null, 6)).toBe('polygon(evenodd, 0px 0px, 100% 0px, 100% 100%, 0px 100%, 0px 0px, 0px 0px, 0px 0px, 0px 0px, 0px 0px, 0px 0px)');
  });
});
