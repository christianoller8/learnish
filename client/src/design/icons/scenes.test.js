import { describe, expect, it } from 'vitest';
import { ICONS } from './paths.js';
import { SCENE_CATEGORIES, SCENE_ICON, SCENE_KEYWORDS, layoutScene, sceneCategory } from './scenes.js';

describe('scene keywords', () => {
  it('has the 64 keywords of the closed list (ARCHITECTURE §5.12), each with a sprite icon', () => {
    expect(SCENE_KEYWORDS).toHaveLength(64);
    expect(new Set(SCENE_KEYWORDS).size).toBe(64);
    for (const keyword of SCENE_KEYWORDS) {
      expect(SCENE_ICON[keyword], keyword).toBeTruthy();
      expect(ICONS[SCENE_ICON[keyword]], `${keyword} -> ${SCENE_ICON[keyword]}`).toBeTruthy();
    }
  });
  it('categorises every keyword', () => {
    for (const [category, list] of Object.entries(SCENE_CATEGORIES)) for (const k of list) expect(sceneCategory(k)).toBe(category);
    expect(sceneCategory('unicorn')).toBeNull();
  });
});

describe('layoutScene', () => {
  const slots = (keywords) => Object.fromEntries(layoutScene(keywords).slots.map((s) => [s.slot, s]));

  it('puts each category in its slot with the documented sizes', () => {
    const l = slots(['library', 'studying', 'teenagers', 'rain', 'dog']);
    expect(l.place).toMatchObject({ keyword: 'library', size: 48 });
    expect(l.center).toMatchObject({ keyword: 'studying', size: 96 });
    expect(l.people).toMatchObject({ keyword: 'teenagers', size: 64 });
    expect(l.weather).toMatchObject({ keyword: 'rain', size: 40 });
    expect(l.companion).toMatchObject({ keyword: 'dog', size: 40 });
  });
  it('moves a second activity to the extra slot', () => {
    const l = slots(['home', 'cooking', 'reading', 'family']);
    expect(l.center.keyword).toBe('cooking');
    expect(l.extra.keyword).toBe('reading');
  });
  it('transport takes the centre without activity, else the extra slot', () => {
    expect(slots(['city', 'bus', 'crowd']).center.keyword).toBe('bus');
    const l = slots(['city', 'cycling', 'train']);
    expect(l.center.keyword).toBe('cycling');
    expect(l.extra.keyword).toBe('train');
  });
  it('without activity or transport the place goes to the centre at 96', () => {
    const l = slots(['beach', 'family']);
    expect(l.center).toMatchObject({ keyword: 'beach', size: 96 });
    expect(l.place).toBeUndefined();
  });
  it('night darkens the plate and keeps the moon', () => {
    const plate = layoutScene(['city', 'walking', 'night']);
    expect(plate.night).toBe(true);
    expect(plate.slots.find((s) => s.slot === 'weather').keyword).toBe('night');
  });
  it('ignores unknown keywords and only takes the first of a category', () => {
    const l = slots(['museum', 'park', 'unicorn']);
    expect(l.center.keyword).toBe('museum');
    expect(Object.keys(l)).toEqual(['center']);
  });
});
