// Tolerant text comparison for typed answers (ARCHITECTURE §6.2). Pure functions, no I/O.
//
// normalize()  - canonical form of a text (case, accents, quotes, hyphens, contractions,
//                number words, US -> UK spelling, punctuation).
// variants()   - expands the ambiguous 's and 'd contractions.
// isTextMatch() compares a response with the accepted answers through both.

// ---------------------------------------------------------------------------
// Number words

const UNITS = {
  zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9,
  ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16,
  seventeen: 17, eighteen: 18, nineteen: 19,
};
const TENS = { twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90 };

const isSmallUnit = (word) => word in UNITS && UNITS[word] >= 1 && UNITS[word] <= 9;

/** Parses "twenty one", "fifteen", "ninety" ... Returns { value, next } or null. */
function parseTail(tokens, i) {
  const word = tokens[i];
  if (word === undefined) return null;
  if (word in TENS) {
    if (isSmallUnit(tokens[i + 1])) return { value: TENS[word] + UNITS[tokens[i + 1]], next: i + 2 };
    return { value: TENS[word], next: i + 1 };
  }
  if (word in UNITS) return { value: UNITS[word], next: i + 1 };
  return null;
}

/** Parses a run of number words starting at i. Returns { value, next } or null. */
function parseNumber(tokens, i) {
  let j = i;
  let value = 0;
  let hundred = false;
  if (isSmallUnit(tokens[j]) && tokens[j + 1] === 'hundred') {
    value = UNITS[tokens[j]] * 100;
    j += 2;
    hundred = true;
  } else if (tokens[j] === 'hundred') {
    value = 100;
    j += 1;
    hundred = true;
  }
  if (hundred) {
    const k = tokens[j] === 'and' ? j + 1 : j;
    const tail = parseTail(tokens, k);
    if (tail) return { value: value + tail.value, next: tail.next };
    return { value, next: j };
  }
  return parseTail(tokens, i);
}

function numberWordsToDigits(tokens) {
  const out = [];
  let i = 0;
  while (i < tokens.length) {
    const parsed = parseNumber(tokens, i);
    if (parsed) {
      out.push(String(parsed.value));
      i = parsed.next;
    } else {
      out.push(tokens[i]);
      i += 1;
    }
  }
  return out;
}

// ---------------------------------------------------------------------------
// US -> UK spelling (closed dictionary)

const US_TO_UK = new Map();

function addForms(usStem, ukStem, suffixes) {
  for (const suffix of suffixes) US_TO_UK.set(usStem + suffix, ukStem + suffix);
}

// -ize / -yze verbs and their derived forms.
const IZE_SUFFIXES = ['e', 'ed', 'es', 'ing', 'ation', 'ations', 'er', 'ers'];
for (const stem of [
  'organ', 'real', 'apolog', 'recogn', 'critic', 'summar', 'memor', 'special', 'emphas', 'minim',
  'maxim', 'civil', 'familiar', 'custom', 'author', 'categor', 'final', 'normal', 'modern',
  'symbol', 'character', 'util', 'priorit', 'general', 'sympath', 'social', 'standard',
]) {
  addForms(`${stem}iz`, `${stem}is`, IZE_SUFFIXES);
}
for (const stem of ['anal', 'paral', 'catal']) {
  addForms(`${stem}yz`, `${stem}ys`, ['e', 'ed', 'es', 'ing', 'er', 'ers']);
}

// -or -> -our.
const OUR_SUFFIXES = ['', 's', 'ed', 'ing', 'ful', 'less', 'able', 'ite', 'ites', 'hood', 'hoods'];
for (const [us, uk] of [
  ['color', 'colour'], ['honor', 'honour'], ['humor', 'humour'], ['neighbor', 'neighbour'],
  ['behavior', 'behaviour'], ['labor', 'labour'], ['flavor', 'flavour'], ['harbor', 'harbour'],
  ['rumor', 'rumour'], ['favor', 'favour'], ['savor', 'savour'], ['vapor', 'vapour'],
  ['odor', 'odour'], ['rigor', 'rigour'], ['endeavor', 'endeavour'], ['armor', 'armour'],
]) {
  addForms(us, uk, OUR_SUFFIXES);
}

// Everything else, spelled out.
const EXPLICIT = {
  // -er -> -re
  center: 'centre', centers: 'centres', centered: 'centred', centering: 'centring',
  theater: 'theatre', theaters: 'theatres', fiber: 'fibre', fibers: 'fibres',
  caliber: 'calibre', somber: 'sombre', maneuver: 'manoeuvre', maneuvers: 'manoeuvres',
  // doubled l
  traveled: 'travelled', traveling: 'travelling', traveler: 'traveller', travelers: 'travellers',
  canceled: 'cancelled', canceling: 'cancelling',
  labeled: 'labelled', labeling: 'labelling', modeled: 'modelled', modeling: 'modelling',
  signaled: 'signalled', signaling: 'signalling', fueled: 'fuelled', fueling: 'fuelling',
  counselor: 'counsellor', counselors: 'counsellors', counseling: 'counselling', counseled: 'counselled',
  marvelous: 'marvellous', jeweler: 'jeweller', jewelry: 'jewellery',
  leveled: 'levelled', leveling: 'levelling', totaled: 'totalled', totaling: 'totalling',
  enrollment: 'enrolment', fulfill: 'fulfil', fulfills: 'fulfils', fulfillment: 'fulfilment',
  skillful: 'skilful', installment: 'instalment',
  // -se / -ce
  defense: 'defence', offense: 'offence', pretense: 'pretence',
  // -ogue
  catalog: 'catalogue', catalogs: 'catalogues', dialog: 'dialogue', dialogs: 'dialogues',
  analog: 'analogue',
  // miscellaneous
  program: 'programme', programs: 'programmes', gray: 'grey', grays: 'greys',
  aging: 'ageing', aluminum: 'aluminium', pajamas: 'pyjamas', airplane: 'aeroplane',
  airplanes: 'aeroplanes', cozy: 'cosy', mom: 'mum', moms: 'mums', plow: 'plough',
  plowed: 'ploughed', sulfur: 'sulphur', mold: 'mould', skeptic: 'sceptic', skeptical: 'sceptical',
  mustache: 'moustache', esthetic: 'aesthetic', anesthesia: 'anaesthesia', pediatric: 'paediatric',
  diarrhea: 'diarrhoea',
};
for (const [us, uk] of Object.entries(EXPLICIT)) US_TO_UK.set(us, uk);

function ukSpelling(token) {
  const apostrophe = token.indexOf("'");
  const base = apostrophe === -1 ? token : token.slice(0, apostrophe);
  const rest = apostrophe === -1 ? '' : token.slice(apostrophe);
  return (US_TO_UK.get(base) ?? base) + rest;
}

// ---------------------------------------------------------------------------
// normalize

/**
 * Canonical form of a text for tolerant comparison.
 * The ambiguous 's and 'd are kept; variants() expands them.
 * @param {unknown} input
 * @returns {string}
 */
export function normalize(input) {
  let s = String(input ?? '');
  // Quotes first: NFKD would turn U+00B4 into "space + accent" and lose the apostrophe.
  s = s.replace(/[‘’ʼ`´′]/g, "'");
  s = s.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase();
  // Hyphens and dashes between letters become a space.
  s = s.replace(/(?<=[a-z])[-‐‑‒–—−](?=[a-z])/g, ' ');
  // Contractions with an unambiguous expansion.
  s = s
    .replace(/\bcan't\b/g, 'can not')
    .replace(/\bcannot\b/g, 'can not')
    .replace(/\bwon't\b/g, 'will not')
    .replace(/\bshan't\b/g, 'shall not')
    .replace(/\blet's\b/g, 'let us')
    .replace(/n't\b/g, ' not')
    .replace(/'m\b/g, ' am')
    .replace(/'re\b/g, ' are')
    .replace(/'ve\b/g, ' have')
    .replace(/'ll\b/g, ' will');
  // Thousands separators, then everything that is not a letter, digit or apostrophe.
  s = s.replace(/(?<=\d),(?=\d{3}(?!\d))/g, '').replace(/[^a-z0-9'\s]/g, ' ');
  // Apostrophes that do not sit between two letters or digits (quotes, dogs').
  // A lone leading 's or 'd (a clitic attached to the word before the gap) is kept for variants().
  s = s
    .replace(/(^|\s)'([sd])(?=\s|$)/g, '$1\u0001$2')
    .replace(/(?<![a-z0-9])'|'(?![a-z0-9])/g, '')
    .replace(/\u0001/g, "'");
  const tokens = s.split(/\s+/).filter(Boolean);
  return numberWordsToDigits(tokens).map(ukSpelling).join(' ');
}

// ---------------------------------------------------------------------------
// variants

const MAX_AMBIGUOUS_TOKENS = 2;

/**
 * Expands the ambiguous contractions of an already normalized text.
 *   X's -> X is, X has, Xs        X'd -> X would, X had
 * With more than two ambiguous tokens only the apostrophes are removed.
 * Remaining apostrophes are always removed.
 * @param {string} normalized
 * @returns {string[]} distinct variants
 */
export function variants(normalized) {
  const tokens = String(normalized ?? '').split(' ').filter(Boolean);
  if (tokens.length === 0) return [''];

  const options = tokens.map((token) => {
    if (token === "'s") return ['has', 'is'];
    if (token === "'d") return ['had', 'would'];
    const s =/^(.+)'s$/.exec(token);
    if (s) return [`${s[1]} is`, `${s[1]} has`, `${s[1]}s`];
    const d = /^(.+)'d$/.exec(token);
    if (d) return [`${d[1]} would`, `${d[1]} had`];
    return [token];
  });
  const ambiguous = options.filter((o) => o.length > 1).length;

  if (ambiguous > MAX_AMBIGUOUS_TOKENS) {
    return [tokens.join(' ').replace(/'/g, '')];
  }

  let combos = [''];
  for (const choice of options) {
    const next = [];
    for (const prefix of combos) {
      for (const option of choice) next.push(prefix === '' ? option : `${prefix} ${option}`);
    }
    combos = next;
  }
  return [...new Set(combos.map((c) => c.replace(/'/g, '')))];
}

// ---------------------------------------------------------------------------
// Public helpers

/**
 * True when the response matches any accepted answer after normalization and variant expansion.
 * A blank response never matches.
 * @param {unknown} response
 * @param {string[]} accepted
 * @returns {boolean}
 */
export function isTextMatch(response, accepted) {
  const normalized = normalize(response);
  if (normalized === '') return false;
  const own = new Set(variants(normalized));
  for (const answer of accepted ?? []) {
    for (const candidate of variants(normalize(answer))) {
      if (candidate !== '' && own.has(candidate)) return true;
    }
  }
  return false;
}

/**
 * Words of a Writing text: tokens separated by whitespace in the original text.
 * @param {unknown} text
 * @returns {number}
 */
export function countWords(text) {
  const trimmed = String(text ?? '').trim();
  return trimmed === '' ? 0 : trimmed.split(/\s+/).length;
}

/**
 * Words of a key word transformation gap: tokens of the normalized text,
 * where a token that still holds an apostrophe (she's, I'd) counts as 2.
 * @param {unknown} text
 * @returns {number}
 */
export function kwtWordCount(text) {
  const normalized = normalize(text);
  if (normalized === '') return 0;
  return normalized.split(' ').reduce((total, token) => total + (token.includes("'") && token !== "'s" && token !== "'d" ? 2 : 1), 0);
}

function containsTokens(haystack, needle) {
  if (needle.length === 0 || needle.length > haystack.length) return false;
  for (let start = 0; start + needle.length <= haystack.length; start += 1) {
    let match = true;
    for (let k = 0; k < needle.length; k += 1) {
      if (haystack[start + k] !== needle[k]) {
        match = false;
        break;
      }
    }
    if (match) return true;
  }
  return false;
}

/**
 * True when the words of `sequence` appear contiguously and in order inside `text`,
 * after normalization and variant expansion.
 * @param {unknown} text
 * @param {unknown} sequence
 * @returns {boolean}
 */
export function containsWordSequence(text, sequence) {
  const wanted = normalize(sequence);
  const haystack = normalize(text);
  if (wanted === '' || haystack === '') return false;
  const needles = variants(wanted).map((v) => v.split(' ').filter(Boolean));
  return variants(haystack).some((variant) => {
    const tokens = variant.split(' ').filter(Boolean);
    return needles.some((needle) => containsTokens(tokens, needle));
  });
}

/**
 * True when the key word appears in the text as a whole word (contractions expanded).
 * @param {unknown} text
 * @param {unknown} keyword
 * @returns {boolean}
 */
export function hasKeyword(text, keyword) {
  return containsWordSequence(text, keyword);
}
