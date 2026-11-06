import { SCENE_ICONS } from './sceneIcons.js';

/**
 * Learnish icon set (DESIGN.md §5.1): 24 x 24 grid, 1.75 stroke, round caps and joins,
 * `currentColor`. Entries with `fill: true` are solid glyphs. Markup is trusted static SVG.
 * @type {Record<string, { body: string, fill?: boolean }>}
 */
export const ICONS = {
  // Navigation
  home: { body: '<path d="M3.5 10.5 12 3.5l8.5 7"/><path d="M5.5 9v10.5a1 1 0 0 0 1 1H10v-6h4v6h3.5a1 1 0 0 0 1-1V9"/>' },
  book: { body: '<path d="M2.5 5.5c2.6-1.4 6-1.4 9.5.6 3.5-2 6.9-2 9.5-.6v13.4c-2.6-1.4-6-1.4-9.5.6-3.5-2-6.9-2-9.5-.6z"/><path d="M12 6.1v13.4"/>' },
  pencil: { body: '<path d="M15.5 4.5l4 4L8.5 19.5H4.5v-4z"/><path d="M13.5 6.5l4 4"/>' },
  stopwatch: { body: '<circle cx="12" cy="13.5" r="7.5"/><path d="M12 10v3.5l2.5 1.5"/><path d="M9.5 2.5h5"/><path d="M18.5 6.5 20 5"/>' },
  'repeat-clock': { body: '<path d="M3.5 12a8.5 8.5 0 1 0 2.5-6"/><path d="M3 3.5V8h4.5"/><path d="M12 8v4l2.5 2"/>' },
  cards: { body: '<rect x="3" y="7" width="13" height="14" rx="2"/><path d="M8 3.5h10.5a2 2 0 0 1 2 2v12"/>' },
  chart: { body: '<path d="M3.5 20.5h17"/><path d="M6.5 16.5V12"/><path d="M11.5 16.5V6"/><path d="M16.5 16.5v-7"/>' },
  album: { body: '<rect x="4.5" y="3" width="15" height="18" rx="2.5"/><circle cx="12" cy="10" r="3.2"/><path d="M8.5 16.5h7"/>' },
  flask: { body: '<path d="M9 3h6"/><path d="M10 3v6.2L4.9 18a1.9 1.9 0 0 0 1.6 2.9h11a1.9 1.9 0 0 0 1.6-2.9L14 9.2V3"/><path d="M7.4 15h9.2"/>' },
  sliders: { body: '<path d="M4 6.5h9M17 6.5h3M4 12h3M11 12h9M4 17.5h11M19 17.5h1"/><circle cx="15" cy="6.5" r="2"/><circle cx="9" cy="12" r="2"/><circle cx="17" cy="17.5" r="2"/>' },

  // Top bar
  search: { body: '<circle cx="11" cy="11" r="6.5"/><path d="m20 20-4.4-4.4"/>' },
  flame: { fill: true, body: '<path d="M12.2 2.2c.9 3.4-1.4 5.1-3.1 7.3C7.6 11.3 6.6 13 6.6 15.2a5.4 5.4 0 0 0 10.8 0c0-2.3-1-4.2-2.4-5.8.1 1.8-.6 3.1-1.7 3.7.5-3.1-.4-7-1.1-10.9z"/>' },
  'flame-outline': { body: '<path d="M12.2 2.2c.9 3.4-1.4 5.1-3.1 7.3C7.6 11.3 6.6 13 6.6 15.2a5.4 5.4 0 0 0 10.8 0c0-2.3-1-4.2-2.4-5.8.1 1.8-.6 3.1-1.7 3.7.5-3.1-.4-7-1.1-10.9z"/>' },
  star: { body: '<path d="M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.8l-5.2 2.8 1-5.8-4.3-4.1 5.9-.9z"/>' },
  user: { body: '<circle cx="12" cy="8" r="3.6"/><path d="M5 20c0-3.7 3-6 7-6s7 2.3 7 6"/>' },
  sun: { body: '<circle cx="12" cy="12" r="3.8"/><path d="M12 2.8v2M12 19.2v2M5.5 5.5l1.4 1.4M17.1 17.1l1.4 1.4M2.8 12h2M19.2 12h2M5.5 18.5l1.4-1.4M17.1 6.9l1.4-1.4"/>' },
  moon: { body: '<path d="M19.5 14.5A8 8 0 1 1 9.5 4.5a6.5 6.5 0 0 0 10 10z"/>' },
  monitor: { body: '<rect x="3" y="4" width="18" height="12.5" rx="2"/><path d="M8.5 20.5h7M12 16.5v4"/>' },
  'chevron-down': { body: '<path d="M5.5 9.5 12 16l6.5-6.5"/>' },
  keyboard: { body: '<rect x="2.5" y="6" width="19" height="12" rx="2"/><path d="M6.5 10h.01M10 10h.01M14 10h.01M17.5 10h.01M7.5 14h9"/>' },

  'panel-left': { body: '<rect x="3.5" y="4.5" width="17" height="15" rx="2.5"/><path d="M9.5 4.5v15"/>' },
  bell: { body: '<path d="M6 16.5V11a6 6 0 0 1 12 0v5.5l1.5 2h-15z"/><path d="M10 20.5a2.2 2.2 0 0 0 4 0"/>' },

  // Players
  play: { body: '<path d="M7.5 4.8v14.4a.8.8 0 0 0 1.2.7l11.4-7.2a.8.8 0 0 0 0-1.4L8.7 4.1a.8.8 0 0 0-1.2.7z"/>' },
  pause: { body: '<path d="M8.5 5v14M15.5 5v14"/>' },
  replay: { body: '<path d="M4 12a8 8 0 1 0 2.6-5.9"/><path d="M4 3.5v4.8h4.8"/>' },
  speed: { body: '<path d="M4.2 17.5a8.5 8.5 0 1 1 15.6 0"/><path d="M12 14l3.8-4.6"/><circle cx="12" cy="14" r="1.2"/>' },
  volume: { body: '<path d="M4 9.5v5h3.5l4.5 4v-13l-4.5 4z"/><path d="M15.5 9.2a4 4 0 0 1 0 5.6"/><path d="M18.3 6.5a8 8 0 0 1 0 11"/>' },
  headphones: { body: '<path d="M4 15.5V12a8 8 0 0 1 16 0v3.5"/><rect x="3" y="14" width="4.5" height="6.5" rx="1.6"/><rect x="16.5" y="14" width="4.5" height="6.5" rx="1.6"/>' },
  mic: { body: '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.5 11a6.5 6.5 0 0 0 13 0"/><path d="M12 17.5V21"/>' },
  stop: { body: '<rect x="6.5" y="6.5" width="11" height="11" rx="2.2"/>' },
  record: { fill: true, body: '<circle cx="12" cy="12" r="6"/>' },
  text: { body: '<path d="M4 6.5h16M4 11h16M4 15.5h10M4 20h6"/>' },
  flag: { body: '<path d="M5.5 21V4"/><path d="M5.5 4.5h11l-2.2 4 2.2 4h-11"/>' },
  grid: { body: '<rect x="4" y="4" width="6.5" height="6.5" rx="1.6"/><rect x="13.5" y="4" width="6.5" height="6.5" rx="1.6"/><rect x="4" y="13.5" width="6.5" height="6.5" rx="1.6"/><rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.6"/>' },
  clock: { body: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>' },
  timer: { body: '<circle cx="12" cy="13.5" r="7.5"/><path d="M12 9.5v4"/><path d="M9.5 2.5h5"/>' },
  eye: { body: '<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="3"/>' },
  'eye-off': { body: '<path d="M9.9 5.8A9.6 9.6 0 0 1 12 5.5c6 0 9.5 6.5 9.5 6.5a16 16 0 0 1-2.7 3.6"/><path d="M6.2 7.6A15.7 15.7 0 0 0 2.5 12S6 18.5 12 18.5a9 9 0 0 0 3.6-.8"/><path d="M9.9 9.9a3 3 0 0 0 4.2 4.2"/><path d="m4 4 16 16"/>' },
  'image-scene': { body: '<rect x="3" y="4.5" width="18" height="15" rx="2.2"/><circle cx="8.5" cy="9.5" r="1.6"/><path d="M3.5 17l5-5 4 4 3-3 5 5"/>' },
  'chevron-left': { body: '<path d="M14.5 5.5 8 12l6.5 6.5"/>' },
  'chevron-right': { body: '<path d="M9.5 5.5 16 12l-6.5 6.5"/>' },
  'arrow-left': { body: '<path d="M19 12H5"/><path d="M11 6l-6 6 6 6"/>' },
  'arrow-right': { body: '<path d="M5 12h14"/><path d="M13 6l6 6-6 6"/>' },

  // States
  check: { body: '<path d="M5 12.5l4.5 4.5L19 7.5"/>' },
  x: { body: '<path d="M6.5 6.5l11 11M17.5 6.5l-11 11"/>' },
  'check-circle': { body: '<circle cx="12" cy="12" r="8.5"/><path d="m8.2 12.4 2.6 2.6 5-5.6"/>' },
  'x-circle': { body: '<circle cx="12" cy="12" r="8.5"/><path d="m9 9 6 6M15 9l-6 6"/>' },
  info: { body: '<circle cx="12" cy="12" r="8.5"/><path d="M12 11v5.5"/><path d="M12 7.6v.1"/>' },
  alert: { body: '<path d="M10.3 4.2 2.6 17.8A2 2 0 0 0 4.3 20.8h15.4a2 2 0 0 0 1.7-3L13.7 4.2a2 2 0 0 0-3.4 0z"/><path d="M12 9.5V13.5M12 17v.1"/>' },
  bulb: { body: '<path d="M9.5 18h5M10.5 21h3"/><path d="M12 3a6 6 0 0 0-3.6 10.8c.6.5 1.1 1.2 1.1 2V16h5v-.2c0-.8.5-1.5 1.1-2A6 6 0 0 0 12 3z"/>' },
  plug: { body: '<path d="M9 2.5V7M15 2.5V7"/><path d="M6.5 7h11v3.5a5.5 5.5 0 0 1-11 0z"/><path d="M12 16v5.5"/>' },
  refresh: { body: '<path d="M20 12a8 8 0 0 1-14.3 4.9"/><path d="M4 12a8 8 0 0 1 14.3-4.9"/><path d="M18.5 3v4.5H14"/><path d="M5.5 21v-4.5H10"/>' },
  loader: { body: '<path d="M12 3.5a8.5 8.5 0 1 0 8.5 8.5"/>' },

  // Data and actions
  calendar: { body: '<rect x="3.5" y="5" width="17" height="15.5" rx="2"/><path d="M3.5 10h17M8 3v4M16 3v4"/>' },
  target: { body: '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="4.5"/><circle cx="12" cy="12" r=".8"/>' },
  'trend-up': { body: '<path d="M3.5 17l6-6 4 4 7-8"/><path d="M15 7h5.5v5.5"/>' },
  'trend-down': { body: '<path d="M3.5 7l6 6 4-4 7 8"/><path d="M15 17h5.5v-5.5"/>' },
  filter: { body: '<path d="M3.5 5.5h17l-6.5 8v5l-4 2v-7z"/>' },
  layers: { body: '<path d="M12 3.5l9 5-9 5-9-5z"/><path d="m3.5 13 8.5 4.8 8.5-4.8"/>' },
  plus: { body: '<path d="M12 5v14M5 12h14"/>' },
  minus: { body: '<path d="M5 12h14"/>' },
  more: { body: '<circle cx="5.5" cy="12" r="1.3"/><circle cx="12" cy="12" r="1.3"/><circle cx="18.5" cy="12" r="1.3"/>' },
  external: { body: '<path d="M14 4h6v6"/><path d="M20 4l-9 9"/><path d="M18 14v4.5a1.5 1.5 0 0 1-1.5 1.5h-11A1.5 1.5 0 0 1 4 18.5v-11A1.5 1.5 0 0 1 5.5 6H10"/>' },
  copy: { body: '<rect x="8.5" y="8.5" width="12" height="12" rx="2"/><path d="M15.5 8.5v-3a2 2 0 0 0-2-2h-8a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h3"/>' },
  trash: { body: '<path d="M4 7h16"/><path d="M9.5 7V4.5h5V7"/><path d="m6.5 7 .8 12.5a1.5 1.5 0 0 0 1.5 1.4h6.4a1.5 1.5 0 0 0 1.5-1.4L17.5 7"/><path d="M10 11v6M14 11v6"/>' },
  lock: { body: '<rect x="4.5" y="10.5" width="15" height="10" rx="2"/><path d="M8 10.5V8a4 4 0 0 1 8 0v2.5"/>' },
  unlock: { body: '<rect x="4.5" y="10.5" width="15" height="10" rx="2"/><path d="M8 10.5V8a4 4 0 0 1 7.6-1.7"/>' },
  key: { body: '<circle cx="8" cy="15.5" r="4"/><path d="M10.8 12.7 20 3.5M16.5 7l2.5 2.5M14 9.5l2 2"/>' },
  'message-check': { body: '<path d="M20.5 12a8.5 8.5 0 0 1-12.4 7.6L3.5 21l1.4-4.6A8.5 8.5 0 1 1 20.5 12z"/><path d="m8.5 12 2.5 2.5 4.5-5"/>' },
  upload: { body: '<path d="M12 15V4"/><path d="M7.5 8.5 12 4l4.5 4.5"/><path d="M4.5 15v3.5A1.5 1.5 0 0 0 6 20h12a1.5 1.5 0 0 0 1.5-1.5V15"/>' },
  download: { body: '<path d="M12 4v11"/><path d="m7.5 10.5 4.5 4.5 4.5-4.5"/><path d="M4.5 15v3.5A1.5 1.5 0 0 0 6 20h12a1.5 1.5 0 0 0 1.5-1.5V15"/>' },

  // Badge emblems (ARCHITECTURE §6.6 keys)
  footprints: { body: '<path d="M8 3.5c1.7 0 2.7 1.8 2.7 4.2S9.700 11 8 11 5.300 9.900 5.300 7.700 6.300 3.500 8 3.500z"/><path d="M8 13.500v1.500"/><path d="M16 9.500c1.700 0 2.700 1.800 2.700 4.200S17.700 17 16 17s-2.700-1.100-2.700-3.300S14.300 9.500 16 9.500z"/><path d="M16 19.500V21"/>' },
  'list-checks': { body: '<path d="M10 6.500h10.500M10 12h10.500M10 17.500h10.500"/><path d="m3.500 6.500 1.300 1.300 2.200-2.600M3.500 12l1.300 1.300L7 10.700M3.500 17.500l1.300 1.300 2.200-2.600"/>' },
  medal: { body: '<circle cx="12" cy="15" r="5"/><path d="M8.500 3.500 12 9.800M15.500 3.500 12 9.800"/><path d="m12 13 .9 1.800 2 .3-1.450 1.400.35 2L12 17.500l-1.800.95.35-2L9.100 15.100l2-.3z"/>' },
  crosshair: { body: '<circle cx="12" cy="12" r="7.500"/><path d="M12 2.500v5M12 16.500v5M2.500 12h5M16.500 12h5"/>' },
  sparkles: { body: '<path d="m11 4 1.800 5.200L18 11l-5.200 1.800L11 18l-1.800-5.200L4 11l5.200-1.800z"/><path d="M19 3.500v3M17.500 5h3M18 17v3M16.500 18.500h3"/>' },
  repeat: { body: '<path d="M4 11V9a3 3 0 0 1 3-3h12"/><path d="m16 3 3 3-3 3"/><path d="M20 13v2a3 3 0 0 1-3 3H5"/><path d="m8 21-3-3 3-3"/>' },
  hammer: { body: '<path d="m13.500 3.500 7 7-3 3-7-7z"/><path d="m11.500 9.500-7.600 7.600a1.400 1.400 0 0 0 2 2l7.600-7.600"/>' },
  'pen-line': { body: '<path d="M15.500 3.500l4 4L8.500 18.500H4.500v-4z"/><path d="M12.500 20.500h8"/>' },
  feather: { body: '<path d="M20.500 3.500c-7 0-13 4.500-13 12V17H9c7.500 0 11.500-6 11.500-13.500z"/><path d="M4 20.500l8-8"/>' },
  ear: { body: '<path d="M7 9.500a5 5 0 0 1 10 0c0 3-2.500 3.500-2.500 6.500a3 3 0 0 1-5.500 1.600"/><path d="M10 9.500a2 2 0 0 1 4 0"/>' },
  'message-circle': { body: '<path d="M20.500 12a8.500 8.500 0 0 1-12.400 7.600L3.500 21l1.400-4.600A8.500 8.500 0 1 1 20.500 12z"/>' },
  brain: { body: '<path d="M9.500 4a3 3 0 0 0-3 3 3 3 0 0 0-2 5 3.200 3.200 0 0 0 2.200 5.200A3 3 0 0 0 12 19V5.500A2.500 2.500 0 0 0 9.500 4z"/><path d="M14.500 4a3 3 0 0 1 3 3 3 3 0 0 1 2 5 3.200 3.200 0 0 1-2.200 5.200A3 3 0 0 1 12 19"/>' },
  'shield-check': { body: '<path d="M12 3l7.500 3v5.500c0 4.500-3.200 8-7.500 9.500-4.300-1.500-7.500-5-7.500-9.500V6z"/><path d="m8.800 12 2.400 2.400 4-4.400"/>' },
  'book-open': { body: '<path d="M12 6.500C10 4.800 6.500 4.300 3 5v13c3.500-.7 7-.2 9 1.500 2-1.700 5.500-2.200 9-1.500V5c-3.500-.7-7-.2-9 1.500z"/><path d="M12 6.500v13"/>' },
  trophy: { body: '<path d="M8 3.5h8v5.5a4 4 0 0 1-8 0z"/><path d="M8 5.5H5.5a3 3 0 0 0 2.900 4.200M16 5.500h2.500a3 3 0 0 1-2.900 4.200"/><path d="M12 13v3.500"/><path d="M8.500 20.500h7l-1-4h-5z"/>' },
  'graduation-cap': { body: '<path d="M2.500 9.500 12 5l9.500 4.500L12 14z"/><path d="M6.500 11.500V16c1.500 1.700 3.400 2.500 5.500 2.500s4-.8 5.500-2.500v-4.500"/><path d="M21.500 9.500V15"/>' },
  mountain: { body: '<path d="m2.500 19.500 6.500-12 4 7 2.500-4 6 9z"/>' },
  crown: { body: '<path d="m3.500 8 4.500 4 4-6.500 4 6.500 4.500-4-1.500 11h-14z"/>' },

  // Speaking scene pictograms
  ...SCENE_ICONS,
};

/**
 * Component shapes (DESIGN.md §5.2). Solid, `currentColor`, 24 x 24 box.
 * @type {Record<string, string>}
 */
export const SHAPES = {
  square: '<rect x="4.5" y="4.5" width="15" height="15" rx="2.5"/>',
  diamond: '<path d="M12 2.8a1.6 1.6 0 0 1 1.1.5l7.6 7.6a1.6 1.6 0 0 1 0 2.2l-7.6 7.6a1.6 1.6 0 0 1-2.2 0l-7.6-7.6a1.6 1.6 0 0 1 0-2.2l7.6-7.6a1.6 1.6 0 0 1 1.1-.5z"/>',
  triangle: '<path d="M10.6 4.3a1.6 1.6 0 0 1 2.8 0l8 14.1a1.6 1.6 0 0 1-1.4 2.4H4a1.6 1.6 0 0 1-1.4-2.4z"/>',
  circle: '<circle cx="12" cy="12" r="8.5"/>',
  capsule: '<rect x="2" y="7.2" width="20" height="9.6" rx="4.8"/>',
};
