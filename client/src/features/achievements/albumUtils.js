import { SKILL_ORDER } from '../../design/skills.js';
import { formatPercent } from '../../lib/utils/format.js';

/**
 * Pure selectors over the album (`GET /api/album`), the badges of `GET /api/gamification` and the plan.
 * The server gives each sticker `variant` as the component id for practice tasks, `paper` for mini-tests
 * and `ink` for mock exams; `Sticker` wants `variant: 'component'` plus `component` (ARCHITECTURE §0.2).
 */

export const isObtained = (sticker) => sticker?.obtainedAt != null;

/** "Part 4" for typed pages, "Mini-test" / "Simulacro" for the two special ones. */
export function partLabel(pageId) {
  if (pageId === 'drill') return 'Mini-test';
  if (pageId === 'exam') return 'Simulacro';
  const match = /\.p(\d+)$/.exec(pageId ?? '');
  return match ? `Part ${match[1]}` : '';
}

/**
 * Props for `<Sticker>` from an album sticker. Call it only for obtained stickers; pending ones are `<Slot>`s.
 * @param {object} sticker
 * @param {{ id: string }} [page]
 */
export function stickerProps(sticker, page) {
  const hasScore = sticker.score != null && sticker.maxScore != null && sticker.maxScore > 0;
  const base = { number: sticker.number, isNew: Boolean(sticker.isNew), titleLang: 'en', title: sticker.title };
  if (sticker.variant === 'ink') {
    return { ...base, variant: 'ink', meta: 'Simulacro', big: hasScore ? sticker.score : undefined };
  }
  if (sticker.variant === 'paper') {
    return { ...base, variant: 'paper', title: String(sticker.title ?? '').replace(/\s*mini-test$/i, ''), meta: 'Mini-test' };
  }
  const part = partLabel(page?.id);
  const meta = hasScore ? `${part}, ${formatPercent((sticker.score / sticker.maxScore) * 100)}`.replace(/^, /, '') : part;
  return {
    ...base,
    variant: 'component',
    component: sticker.component ?? (SKILL_ORDER.includes(sticker.variant) ? sticker.variant : undefined),
    score: hasScore ? sticker.score : undefined,
    maxScore: hasScore ? sticker.maxScore : undefined,
    meta,
  };
}

/** `{ total, obtained, complete }` for one album page. */
export function pageStats(page) {
  const total = page?.stickers?.length ?? 0;
  const obtained = (page?.stickers ?? []).filter(isObtained).length;
  return { total, obtained, complete: total > 0 && obtained === total };
}

/**
 * Route that starts the task behind a slot. Mini-tests open the practice player in mini-test mode.
 * @param {string} pageId
 * @param {string} taskId
 * @param {string} [returnTo]
 */
export function taskRoute(pageId, taskId, returnTo) {
  if (pageId === 'exam') return '/exams';
  if (pageId === 'drill') {
    const query = new URLSearchParams({ mode: 'minitest' });
    if (returnTo) query.set('return', returnTo);
    return `/practice/task/${taskId}?${query}`;
  }
  if (pageId?.startsWith('writing.')) return `/writing/task/${taskId}`;
  if (pageId?.startsWith('speaking.')) return `/speaking/task/${taskId}`;
  return `/practice/task/${taskId}`;
}

/** Finds a sticker (and its page) by album number. */
export function findSticker(album, number) {
  for (const page of album?.pages ?? []) {
    const sticker = page.stickers.find((s) => s.number === number);
    if (sticker) return { page, sticker };
  }
  return null;
}

/** Page to open first: the first one with a gap, else the first one. */
export function defaultPageId(album) {
  const pages = album?.pages ?? [];
  if (!pages.length) return null;
  return (pages.find((p) => !pageStats(p).complete) ?? pages[0]).id;
}

/**
 * Groups album pages by paper for the side index: "Reading y Use of English · Parte 1" becomes the group
 * "Reading y Use of English" with the item "Parte 1". Pages without a dot (Teoría, Simulacros) share a headless group.
 * @param {{ id: string, titleEs: string }[]} pages
 * @returns {{ label: string|null, items: { page: object, label: string }[] }[]}
 */
export function groupAlbumPages(pages) {
  const groups = [];
  for (const page of pages) {
    const [head, tail] = page.titleEs.includes(' · ') ? page.titleEs.split(' · ') : [null, page.titleEs];
    let group = groups.find((g) => g.label === head);
    if (!group) {
      group = { label: head, items: [] };
      groups.push(group);
    }
    group.items.push({ page, label: tail });
  }
  return groups;
}

/** Numbers flagged `isNew` (not yet seen), as a Set. */
export function newNumbers(album) {
  const result = new Set();
  for (const page of album?.pages ?? []) for (const s of page.stickers) if (s.isNew) result.add(s.number);
  return result;
}

const TIER_LABEL = { bronze: 'Bronce', silver: 'Plata', gold: 'Oro', holo: 'Holo' };
export const tierLabel = (tier) => TIER_LABEL[tier] ?? '';

/** Badges numbered 1..n in the order of ARCHITECTURE §6.6, with a tier label and an `unlocked` flag. */
export function badgeEntries(badges) {
  return (badges ?? []).map((badge, i) => ({ ...badge, number: i + 1, tierLabel: tierLabel(badge.tier), unlocked: badge.unlockedAt != null }));
}

/** @param {'all'|'unlocked'|'locked'} filter */
export function filterBadges(entries, filter) {
  if (filter === 'unlocked') return entries.filter((b) => b.unlocked);
  if (filter === 'locked') return entries.filter((b) => !b.unlocked);
  return entries;
}

/**
 * Album strip for Inicio: up to 6 recent stickers and up to 2 slots of the plan's tasks (DESIGN.md §7.3).
 * With nothing stuck yet it shows 8 numbered slots (the plan's first, then the next ones in the album).
 */
export function stripFor(album, plan, { recentMax = 6, slotMax = 2, emptyMax = 8 } = {}) {
  const planSlots = (plan?.items ?? [])
    .filter((item) => item.albumNumber != null && !item.stickerObtained)
    .map((item) => ({ number: item.albumNumber, href: item.route }));
  const stickers = (album?.recent ?? []).slice(0, recentMax).map((r) => {
    const found = findSticker(album, r.number);
    return { number: r.number, taskId: r.taskId, component: r.component, isNew: Boolean(r.isNew), pageId: found?.page.id ?? null, sticker: found?.sticker ?? null, page: found?.page ?? null };
  });
  const empty = !album || album.obtained === 0 || stickers.length === 0;
  if (!empty) return { stickers, slots: dedupe(planSlots).slice(0, slotMax), empty: false };

  const pending = [];
  for (const page of album?.pages ?? []) {
    for (const s of page.stickers) if (!isObtained(s)) pending.push({ number: s.number, href: taskRoute(page.id, s.taskId) });
  }
  return { stickers: [], slots: dedupe([...planSlots, ...pending]).slice(0, emptyMax), empty: true };
}

function dedupe(slots) {
  const seen = new Set();
  return slots.filter((s) => (seen.has(s.number) ? false : seen.add(s.number)));
}

/** Shortens "Reading y Use of English · Parte 1" style titles to a form without middle dots (DESIGN.md §9.2). */
export function cleanTitle(text) {
  return String(text ?? '').replace(/\s·\s/g, ', ');
}
