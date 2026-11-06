// Volume checks of `--strict` mode (ARCHITECTURE §5.16): minimum amounts of content.
import { VOLUMES } from './constants.js';

/**
 * @param {{ kind: string, id: string, data: any }[]} entries valid entries
 * @returns {{ code: string, message: string }[]} one entry per shortfall
 */
export function checkVolumes(entries) {
  const shortfalls = [];
  const need = (what, have, want) => {
    if (have < want) shortfalls.push({ code: 'volume', message: `${what}: ${have} of ${want} required` });
  };

  const tasks = entries.filter((e) => e.kind === 'task').map((e) => e.data);
  const count = (pred) => tasks.filter(pred).length;

  for (const [type, want] of Object.entries(VOLUMES.practice)) {
    need(`practice ${type}`, count((t) => t.type === type && t.pool === 'practice'), want);
  }
  need('mini-tests (drill)', count((t) => t.type === 'drill' && t.pool === 'minitest'), VOLUMES.minitest);
  for (const [type, want] of Object.entries(VOLUMES.mock)) {
    need(`mock ${type}`, count((t) => t.type === type && t.pool === 'mock'), want);
  }
  for (const [genre, want] of Object.entries(VOLUMES.writingP2Genres)) {
    need(`practice writing.p2 ${genre}`, count((t) => t.type === 'writing.p2' && t.pool === 'practice' && t.genre === genre), want);
  }

  const theory = entries.filter((e) => e.kind === 'theory').map((e) => e.data);
  need('grammar pages', theory.filter((t) => t.kind === 'grammar').length, VOLUMES.grammar);
  need('guide pages', theory.filter((t) => t.kind === 'guide').length, VOLUMES.guides);

  const decks = entries.filter((e) => e.kind === 'vocab').map((e) => e.data);
  need('vocabulary decks', decks.length, VOLUMES.decks);
  for (const deck of decks) need(`cards in deck ${deck.deck}`, deck.cards.length, VOLUMES.cardsPerDeck);

  need('mock exams', entries.filter((e) => e.kind === 'exam').length, VOLUMES.exams);
  return shortfalls;
}
