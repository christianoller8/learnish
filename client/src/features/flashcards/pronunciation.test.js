import { describe, expect, it } from 'vitest';
import { pronunciationText, visibleFaceText } from './pronunciation.js';

describe('pronunciationText', () => {
  it('fills the gap of a collocation with the answer, whatever the underscore count', () => {
    expect(pronunciationText({ deck: 'collocations', front: 'make a ___', back: 'decision' })).toBe('make a decision');
    expect(pronunciationText({ deck: 'collocations', front: 'take ____ of the situation', back: 'advantage' })).toBe('take advantage of the situation');
    expect(pronunciationText({ deck: 'collocations', front: 'a ________ idea', back: 'bright' })).toBe('a bright idea');
  });

  it('keeps a collocation without a gap as it is', () => {
    expect(pronunciationText({ deck: 'collocations', front: 'heavy rain', back: 'x' })).toBe('heavy rain');
  });

  it('reads the phrasal verb from the front', () => {
    expect(pronunciationText({ deck: 'phrasal-verbs', front: 'put off', back: 'postpone' })).toBe('put off');
  });

  it('reads the derived word of a word-formation card from the back', () => {
    expect(pronunciationText({ deck: 'word-formation', front: 'DECIDE', back: 'decision' })).toBe('decision');
  });

  it('falls back to the front for an unknown deck and tolerates missing fields', () => {
    expect(pronunciationText({ deck: 'new-deck', front: 'hello', back: 'hola' })).toBe('hello');
    expect(pronunciationText({ deck: 'word-formation' })).toBe('');
    expect(pronunciationText(null)).toBe('');
  });
});

describe('visibleFaceText', () => {
  const card = { deck: 'phrasal-verbs', front: 'put off', back: 'postpone', example: 'Do not put off the call.' };
  it('is the word on the front and the example on the back', () => {
    expect(visibleFaceText(card, false)).toBe('put off');
    expect(visibleFaceText(card, true)).toBe('Do not put off the call.');
  });
  it('uses the word on the back when the card has no example', () => {
    expect(visibleFaceText({ ...card, example: '' }, true)).toBe('put off');
  });
});
