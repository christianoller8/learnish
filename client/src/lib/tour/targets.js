/**
 * Anchors of the guided tour (MEJORAS R20). Elements opt in with `<div {...tourAttr(TOUR_TARGETS.xp)}>` and the
 * tour finds them with `[data-tour="…"]`. The rail steps use the `data-nav` attributes that already exist.
 */
export const TOUR_TARGETS = {
  search: 'search',
  streak: 'streak',
  xp: 'xp',
  homePlan: 'home-plan',
  homeChallenges: 'home-challenges',
};

/** @param {string} id  one of `TOUR_TARGETS` */
export const tourAttr = (id) => ({ 'data-tour': id });
