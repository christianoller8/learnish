/**
 * Speaking Part 2 scene pictograms (DESIGN.md §5.5). Scenes carry 2 to 5 `keywords` from a closed list;
 * the UI composes a 4:3 plate of pictograms. This module maps every keyword to a sprite icon and decides
 * where each one goes. The pictograms live in the sprite as `scene-*` icons (see `SCENE_ICONS`).
 *
 * @typedef {'place'|'people'|'activity'|'transport'|'weather'|'companion'} SceneCategory
 */

/** @type {Record<SceneCategory, string[]>} */
export const SCENE_CATEGORIES = {
  place: ['city', 'village', 'countryside', 'beach', 'mountain', 'forest', 'park', 'garden', 'home', 'kitchen', 'classroom', 'office', 'library', 'museum', 'hospital', 'shop', 'market', 'restaurant', 'cafe', 'stadium', 'gym', 'concert', 'festival', 'theatre', 'cinema', 'airport'],
  people: ['people', 'family', 'friends', 'children', 'teenagers', 'elderly', 'crowd', 'alone'],
  activity: ['camping', 'hiking', 'swimming', 'running', 'football', 'cycling', 'cooking', 'reading', 'painting', 'music', 'dancing', 'volunteering', 'studying', 'working', 'shopping', 'celebration', 'computer', 'phone'],
  transport: ['train', 'bus', 'car', 'bicycle', 'boat', 'plane'],
  weather: ['rain', 'snow', 'sun', 'night'],
  companion: ['animals', 'dog'],
};

/** Keyword to sprite icon (existing icons are reused where they already read well). */
export const SCENE_ICON = {
  // places
  city: 'scene-city', village: 'scene-village', countryside: 'scene-tree', beach: 'scene-wave', mountain: 'mountain', forest: 'scene-tree', park: 'scene-tree',
  garden: 'scene-flower', home: 'home', kitchen: 'scene-fork', classroom: 'pencil', office: 'scene-city', library: 'book-open', museum: 'scene-museum',
  hospital: 'scene-cross', shop: 'scene-bag', market: 'scene-bag', restaurant: 'scene-fork', cafe: 'scene-cup', stadium: 'scene-ball', gym: 'scene-dumbbell',
  concert: 'scene-music', festival: 'scene-music', theatre: 'scene-mask', cinema: 'scene-film', airport: 'scene-plane',
  // people
  people: 'scene-people', family: 'scene-people', friends: 'scene-people', children: 'scene-child', teenagers: 'scene-people', elderly: 'scene-person', crowd: 'scene-people', alone: 'scene-person',
  // activities
  camping: 'scene-tent', hiking: 'mountain', swimming: 'scene-wave', running: 'scene-run', football: 'scene-ball', cycling: 'scene-bike', cooking: 'scene-fork',
  reading: 'book-open', painting: 'scene-brush', music: 'scene-music', dancing: 'scene-run', volunteering: 'scene-heart', studying: 'scene-laptop', working: 'scene-laptop',
  shopping: 'scene-bag', celebration: 'sparkles', computer: 'scene-laptop', phone: 'scene-phone',
  // transport
  train: 'scene-train', bus: 'scene-bus', car: 'scene-car', bicycle: 'scene-bike', boat: 'scene-boat', plane: 'scene-plane',
  // weather and time
  rain: 'scene-rain', snow: 'scene-snow', sun: 'sun', night: 'moon',
  // companions
  animals: 'scene-paw', dog: 'scene-paw',
};

/** Every keyword in the closed list (64; DESIGN.md says 65 but lists 64). */
export const SCENE_KEYWORDS = Object.values(SCENE_CATEGORIES).flat();

/** @param {string} keyword @returns {SceneCategory|null} */
export function sceneCategory(keyword) {
  for (const [category, list] of Object.entries(SCENE_CATEGORIES)) if (list.includes(keyword)) return /** @type {SceneCategory} */ (category);
  return null;
}

/**
 * Plate layout (DESIGN.md §5.5): one pictogram per slot, first keyword of each category wins.
 *   place: top-left (48) · weather: top-right (40) · activity: centre (96) · people: bottom-left (64) · companion: bottom-right (40).
 * A second activity goes to "extra" (bottom-right, 40). Transport takes the centre when there is no activity,
 * otherwise "extra". Without activity and transport the place moves to the centre at 96. `night` darkens the plate.
 *
 * @param {string[]} keywords
 * @returns {{ night: boolean, slots: { slot: 'place'|'weather'|'center'|'people'|'companion'|'extra', keyword: string, icon: string, size: number }[] }}
 */
export function layoutScene(keywords) {
  const byCategory = {};
  const extras = [];
  for (const keyword of keywords) {
    const category = sceneCategory(keyword);
    if (!category) continue;
    if (byCategory[category]) {
      if (category === 'activity') extras.push(keyword);
      continue;
    }
    byCategory[category] = keyword;
  }
  const slots = [];
  const push = (slot, keyword, size) => keyword && slots.push({ slot, keyword, icon: SCENE_ICON[keyword], size });

  let centre = byCategory.activity;
  let extra = extras[0];
  if (byCategory.transport) {
    if (!centre) centre = byCategory.transport;
    else extra ??= byCategory.transport;
  }
  const placeToCentre = !centre && byCategory.place;
  if (placeToCentre) {
    push('center', byCategory.place, 96);
  } else {
    push('place', byCategory.place, 48);
    push('center', centre, 96);
  }
  push('weather', byCategory.weather, 40);
  push('people', byCategory.people, 64);
  push('companion', byCategory.companion, 40);
  push('extra', extra, 40);
  return { night: byCategory.weather === 'night', slots };
}
