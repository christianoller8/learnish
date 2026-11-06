import { describe, expect, it } from 'vitest';
import {
  containsWordSequence,
  countWords,
  hasKeyword,
  isTextMatch,
  kwtWordCount,
  normalize,
  variants,
} from '../../src/domain/text.js';

describe('normalize', () => {
  it('handles null, undefined and non-strings', () => {
    expect(normalize(null)).toBe('');
    expect(normalize(undefined)).toBe('');
    expect(normalize(42)).toBe('42');
  });

  it('lowercases, trims and collapses whitespace', () => {
    expect(normalize('  The   QUICK \t fox\n')).toBe('the quick fox');
  });

  it('removes diacritics (café = cafe)', () => {
    expect(normalize('café')).toBe('cafe');
    expect(normalize('Naïve façade')).toBe('naive facade');
  });

  it('unifies curly quotes and similar marks into a straight apostrophe', () => {
    expect(normalize('There’s')).toBe("there's");
    expect(normalize('There‘s')).toBe("there's");
    expect(normalize('Thereʼs')).toBe("there's");
    expect(normalize('There`s')).toBe("there's");
    expect(normalize('There´s')).toBe("there's");
    expect(normalize('There′s')).toBe("there's");
  });

  it('turns hyphens between letters into a space (well-known = well known)', () => {
    expect(normalize('well-known')).toBe('well known');
    expect(normalize('well–known')).toBe('well known');
  });

  it('drops other punctuation', () => {
    expect(normalize('Don’t touch, please!')).toBe('do not touch please');
    expect(normalize('"Hello", she said.')).toBe('hello she said');
    expect(normalize('word...word')).toBe('word word');
  });

  it('strips apostrophes that are not inside a word', () => {
    expect(normalize("the dogs' toys")).toBe('the dogs toys');
    expect(normalize("'hello'")).toBe('hello');
  });

  describe('contractions', () => {
    it.each([
      ["can't", 'can not'],
      ['cannot', 'can not'],
      ["won't", 'will not'],
      ["shan't", 'shall not'],
      ["let's", 'let us'],
      ["don't", 'do not'],
      ["isn't", 'is not'],
      ["mustn't", 'must not'],
      ["needn't", 'need not'],
      ["I'm", 'i am'],
      ["you're", 'you are'],
      ["we've", 'we have'],
      ["they'll", 'they will'],
    ])('%s -> %s', (input, expected) => {
      expect(normalize(input)).toBe(expected);
    });

    it('leaves the ambiguous \'s and \'d for variants()', () => {
      expect(normalize("She's here and I'd go")).toBe("she's here and i'd go");
    });

    it('treats the auditoría case "There\'s no need" consistently', () => {
      expect(normalize("There's no need")).toBe("there's no need");
    });
  });

  describe('number words', () => {
    it('six = 6', () => {
      expect(normalize('six')).toBe('6');
      expect(normalize('Six years ago')).toBe('6 years ago');
    });

    it('converts zero to twenty', () => {
      expect(normalize('zero')).toBe('0');
      expect(normalize('ten')).toBe('10');
      expect(normalize('nineteen')).toBe('19');
      expect(normalize('twenty')).toBe('20');
    });

    it('converts tens and compound tens', () => {
      expect(normalize('thirty')).toBe('30');
      expect(normalize('ninety')).toBe('90');
      expect(normalize('twenty one')).toBe('21');
      expect(normalize('twenty-one')).toBe('21');
      expect(normalize('sixty-five years')).toBe('65 years');
    });

    it('converts hundreds', () => {
      expect(normalize('hundred')).toBe('100');
      expect(normalize('one hundred')).toBe('100');
      expect(normalize('two hundred and fifty')).toBe('250');
      expect(normalize('three hundred twelve')).toBe('312');
    });

    it('does not glue unrelated number words', () => {
      expect(normalize('twenty twenty')).toBe('20 20');
      expect(normalize('ten one')).toBe('10 1');
    });

    it('keeps "and" when it does not join numbers', () => {
      expect(normalize('one hundred and then')).toBe('100 and then');
    });

    it('treats written digits and words as equal', () => {
      expect(normalize('6')).toBe(normalize('six'));
      expect(normalize('21')).toBe(normalize('twenty-one'));
    });

    it('removes thousands separators between digits', () => {
      expect(normalize('1,000')).toBe('1000');
    });
  });

  describe('US to UK spelling', () => {
    it.each([
      ['canceled', 'cancelled'],
      ['canceling', 'cancelling'],
      ['color', 'colour'],
      ['favorite', 'favourite'],
      ['center', 'centre'],
      ['theater', 'theatre'],
      ['traveled', 'travelled'],
      ['traveler', 'traveller'],
      ['organize', 'organise'],
      ['organized', 'organised'],
      ['organization', 'organisation'],
      ['realize', 'realise'],
      ['apologize', 'apologise'],
      ['recognize', 'recognise'],
      ['analyze', 'analyse'],
      ['program', 'programme'],
      ['neighbor', 'neighbour'],
      ['behavior', 'behaviour'],
      ['gray', 'grey'],
      ['defense', 'defence'],
    ])('%s -> %s', (us, uk) => {
      expect(normalize(us)).toBe(uk);
      expect(normalize(uk)).toBe(uk);
    });

    it('maps whole words only', () => {
      expect(normalize('size prize')).toBe('size prize');
      expect(normalize('programmer')).toBe('programmer');
    });

    it('maps a word that carries a possessive', () => {
      expect(normalize("the color's tone")).toBe("the colour's tone");
    });
  });
});

describe('variants', () => {
  it('expands \'s into is, has and the plain form', () => {
    expect(new Set(variants("she's"))).toEqual(new Set(['she is', 'she has', 'shes']));
  });

  it('expands \'d into would and had', () => {
    expect(new Set(variants("i'd"))).toEqual(new Set(['i would', 'i had']));
  });

  it('combines up to two ambiguous tokens', () => {
    const out = variants("he's sure she'd go");
    expect(out).toHaveLength(6);
    expect(out).toContain('he is sure she would go');
    expect(out).toContain('he has sure she had go');
    expect(out).toContain('hes sure she would go');
  });

  it('only strips apostrophes when there are more than two ambiguous tokens', () => {
    expect(variants("he's she's it's")).toEqual(['hes shes its']);
  });

  it('removes remaining apostrophes', () => {
    expect(variants("6 o'clock")).toEqual(['6 oclock']);
  });

  it('returns a single variant when nothing is ambiguous', () => {
    expect(variants('plain text')).toEqual(['plain text']);
  });

  it('returns a single empty variant for empty input', () => {
    expect(variants('')).toEqual(['']);
  });

  it('never returns duplicates', () => {
    const out = variants("it's");
    expect(new Set(out).size).toBe(out.length);
  });
});

describe('isTextMatch', () => {
  it('matches exact answers regardless of case and spacing', () => {
    expect(isTextMatch('  Despite ', ['despite'])).toBe(true);
  });

  it('is false for a blank response even if an accepted answer is blank', () => {
    expect(isTextMatch('', [''])).toBe(false);
    expect(isTextMatch('  ', ['despite'])).toBe(false);
    expect(isTextMatch(null, ['despite'])).toBe(false);
  });

  it('is false when there is nothing to compare against', () => {
    expect(isTextMatch('despite', [])).toBe(false);
  });

  it('is false for a wrong answer', () => {
    expect(isTextMatch('although', ['despite'])).toBe(false);
  });

  it('accepts "There\'s no need" for "there is no need" and vice versa (CON-02)', () => {
    expect(isTextMatch("There's no need", ['there is no need'])).toBe(true);
    expect(isTextMatch('There is no need', ["there's no need"])).toBe(true);
  });

  it('six = 6', () => {
    expect(isTextMatch('six years ago', ['6 years ago'])).toBe(true);
    expect(isTextMatch('6 years ago', ['six years ago'])).toBe(true);
  });

  it('canceled = cancelled', () => {
    expect(isTextMatch('canceled', ['cancelled'])).toBe(true);
    expect(isTextMatch('cancelled', ['canceled'])).toBe(true);
  });

  it('café = cafe', () => {
    expect(isTextMatch('café', ['cafe'])).toBe(true);
    expect(isTextMatch('cafe', ['café'])).toBe(true);
  });

  it("she's = she is / she has", () => {
    expect(isTextMatch("she's", ['she is'])).toBe(true);
    expect(isTextMatch("she's", ['she has'])).toBe(true);
    expect(isTextMatch('she has', ["she's"])).toBe(true);
    expect(isTextMatch("she's", ['she was'])).toBe(false);
  });

  it("I'd = I would / I had", () => {
    expect(isTextMatch("I'd", ['I would'])).toBe(true);
    expect(isTextMatch("I'd", ['I had'])).toBe(true);
    expect(isTextMatch('I would', ["I'd"])).toBe(true);
    expect(isTextMatch("I'd", ['I did'])).toBe(false);
  });

  it('well-known = well known', () => {
    expect(isTextMatch('well-known', ['well known'])).toBe(true);
    expect(isTextMatch('well known', ['well-known'])).toBe(true);
  });

  it('keeps the contractions the current app already supported', () => {
    expect(isTextMatch("you don't need to finish the report today", ['you do not need to finish the report today'])).toBe(true);
    expect(isTextMatch("he couldn't keep working", ['he could not keep working'])).toBe(true);
    expect(isTextMatch("I can't go", ['I cannot go'])).toBe(true);
    expect(isTextMatch("you needn't finish", ['you need not finish'])).toBe(true);
    expect(isTextMatch("It's six years since I last saw my cousin", ['it is six years since i last saw my cousin'])).toBe(true);
  });

  it('matches any of several accepted answers', () => {
    expect(isTextMatch('anybody', ['anyone', 'anybody'])).toBe(true);
  });

  it('is true when the answers differ only by punctuation or curly quotes', () => {
    expect(isTextMatch('Don’t touch!', ["don't touch"])).toBe(true);
  });
});

describe('countWords', () => {
  it('counts whitespace separated tokens of the original text', () => {
    expect(countWords('one two  three\nfour')).toBe(4);
    expect(countWords("don't")).toBe(1);
    expect(countWords('well-known')).toBe(1);
  });

  it('is 0 for blank input', () => {
    expect(countWords('')).toBe(0);
    expect(countWords('   ')).toBe(0);
    expect(countWords(null)).toBe(0);
  });
});

describe('kwtWordCount', () => {
  it('expands contractions (don\'t = 2)', () => {
    expect(kwtWordCount("don't need")).toBe(3);
    expect(kwtWordCount("needn't")).toBe(2);
    expect(kwtWordCount("I couldn't")).toBe(3);
  });

  it('counts a token that keeps an apostrophe as 2', () => {
    expect(kwtWordCount("she's gone")).toBe(3);
    expect(kwtWordCount("I'd go")).toBe(3);
  });

  it('counts plain words', () => {
    expect(kwtWordCount('the last time')).toBe(3);
    expect(kwtWordCount('')).toBe(0);
    expect(kwtWordCount(null)).toBe(0);
  });

  it('ignores punctuation and extra spaces', () => {
    expect(kwtWordCount('  is  not  allowed. ')).toBe(3);
  });
});

describe('hasKeyword', () => {
  it('finds the keyword as a word', () => {
    expect(hasKeyword('I saw my cousin', 'SAW')).toBe(true);
    expect(hasKeyword('i saw my cousin', 'saw')).toBe(true);
  });

  it('does not match inside another word', () => {
    expect(hasKeyword('I saw my cousin', 'SA')).toBe(false);
    expect(hasKeyword('I sawed it', 'SAW')).toBe(false);
  });

  it('finds the keyword inside a contraction', () => {
    expect(hasKeyword("you needn't finish", 'NEED')).toBe(true);
    expect(hasKeyword("you don't need to", 'NOT')).toBe(true);
  });

  it("finds the keyword through the 's ambiguity", () => {
    expect(hasKeyword("he's gone", 'HAS')).toBe(true);
    expect(hasKeyword("he's gone", 'IS')).toBe(true);
  });

  it('is false for a missing keyword or blank inputs', () => {
    expect(hasKeyword('I saw my cousin', 'KNEW')).toBe(false);
    expect(hasKeyword('', 'SAW')).toBe(false);
    expect(hasKeyword('I saw', '')).toBe(false);
    expect(hasKeyword(null, null)).toBe(false);
  });

  it('applies the same normalization to the keyword', () => {
    expect(hasKeyword('six years', 'SIX')).toBe(true);
    expect(hasKeyword('a well-known author', 'WELL-KNOWN')).toBe(true);
  });
});

describe('containsWordSequence', () => {
  it('finds a contiguous sequence of words', () => {
    expect(containsWordSequence('the last time I saw my cousin', 'I saw')).toBe(true);
    expect(containsWordSequence('the last time I saw my cousin', 'saw my cousin')).toBe(true);
  });

  it('requires contiguity and order', () => {
    expect(containsWordSequence('the last time I saw my cousin', 'I cousin')).toBe(false);
    expect(containsWordSequence('the last time I saw my cousin', 'saw I')).toBe(false);
  });

  it('works through contractions and variants', () => {
    expect(containsWordSequence("he's not here", 'he is')).toBe(true);
    expect(containsWordSequence("you don't need", 'do not need')).toBe(true);
  });

  it('is false for empty sequences or text', () => {
    expect(containsWordSequence('anything', '')).toBe(false);
    expect(containsWordSequence('', 'a')).toBe(false);
  });
});
