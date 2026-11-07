/** What the speech synthesizer should read for a vocabulary card (MEJORAS R2). Pure. */

/**
 * The word or phrase of a card, as it should sound.
 * - collocations: the front with its gap (`___` or longer) filled by the answer ("make a decision")
 * - phrasal verbs: the front ("put off")
 * - word formation: the derived word on the back ("decision")
 * @param {{ deck?: string, front?: string, back?: string }|null|undefined} card
 */
export function pronunciationText(card) {
  if (!card) return '';
  const front = card.front ?? '';
  const back = card.back ?? '';
  if (card.deck === 'word-formation') return back;
  if (card.deck === 'collocations') return front.replace(/_{3,}/g, back).replace(/\s+/g, ' ').trim();
  return front;
}

/**
 * The text read by the `P` key: the word on the front, the example on the back (the word again without one).
 * @param {{ deck?: string, front?: string, back?: string, example?: string }} card
 * @param {boolean} flipped
 */
export function visibleFaceText(card, flipped) {
  if (flipped && card?.example) return card.example;
  return pronunciationText(card);
}
