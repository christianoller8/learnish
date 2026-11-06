/**
 * Listening speech engine on top of the Web Speech API (ARCHITECTURE §8.14). The pure functions
 * (`pickVoices`, `chunkText`, `buildQueue`) hold the risk and are tested on their own; `createSpeechPlayer`
 * is a thin sequencer over `speechSynthesis` ("repeat" = cancel + play; pause/resume is not reliable).
 */

const FEMALE_NAMES = new Set([
  'hazel', 'susan', 'sonia', 'libby', 'maisie', 'mia', 'zira', 'aria', 'jenny', 'emma', 'michelle', 'ava', 'samantha', 'serena', 'kate', 'fiona',
  'karen', 'moira', 'tessa', 'victoria', 'amy', 'joanna', 'ivy', 'salli', 'kimberly', 'heather', 'linda', 'catherine', 'elsie', 'natasha', 'clara', 'sara', 'female',
]);
const MALE_NAMES = new Set([
  'george', 'ryan', 'thomas', 'alfie', 'mark', 'david', 'guy', 'davis', 'eric', 'roger', 'daniel', 'oliver', 'arthur', 'james', 'richard', 'brian',
  'matthew', 'joey', 'justin', 'kevin', 'ronald', 'liam', 'rishi', 'jason', 'tony', 'steffan', 'male',
]);

/**
 * Gender of a voice from its name, or null when unknown.
 * @param {string} name
 * @returns {'female'|'male'|null}
 */
export function genderOfVoice(name) {
  const tokens = String(name ?? '').toLowerCase().split(/[^a-z]+/).filter(Boolean);
  if (tokens.some((t) => FEMALE_NAMES.has(t))) return 'female';
  if (tokens.some((t) => MALE_NAMES.has(t))) return 'male';
  return null;
}

const normalizeLang = (lang) => String(lang ?? '').toLowerCase().replace('_', '-');

/** Lower is better: en-GB natural/online, en-GB local, Google UK English, any other English. */
function tierOf(voice) {
  const lang = normalizeLang(voice.lang);
  const name = String(voice.name ?? '');
  if (lang === 'en-gb') {
    if (/google uk english/i.test(name)) return 2;
    return /natural|online/i.test(name) ? 0 : 1;
  }
  return 3;
}

/**
 * Picks one female and one male English voice, best first: en-GB "Natural"/"Online" (Edge), en-GB local
 * voices (Hazel, George, Susan, Sonia, Ryan, Libby…), "Google UK English", any other English voice.
 * `preferredURI` is the voice chosen in Settings: it takes its own gender (or both when its gender is unknown).
 * With a single voice available, both speakers share it.
 *
 * @param {{ name: string, lang: string, voiceURI?: string }[] | undefined | null} voices
 * @param {string} [preferredURI]
 * @returns {{ female: any, male: any, quality: 'en-GB'|'en'|'none' }}
 */
export function pickVoices(voices, preferredURI) {
  const english = (voices ?? [])
    .map((voice, index) => ({ voice, index }))
    .filter(({ voice }) => normalizeLang(voice.lang).startsWith('en'))
    .sort((a, b) => tierOf(a.voice) - tierOf(b.voice) || a.index - b.index)
    .map(({ voice }) => voice);
  if (english.length === 0) return { female: null, male: null, quality: 'none' };

  const females = english.filter((v) => genderOfVoice(v.name) === 'female');
  const males = english.filter((v) => genderOfVoice(v.name) === 'male');
  const unknown = english.filter((v) => genderOfVoice(v.name) === null);
  let female = females[0] ?? unknown[0] ?? males[0] ?? null;
  let male = males[0] ?? unknown.find((v) => v !== female) ?? female;

  const preferred = preferredURI ? english.find((v) => (v.voiceURI ?? v.name) === preferredURI) : null;
  if (preferred) {
    const gender = genderOfVoice(preferred.name);
    if (gender === 'female') female = preferred;
    else if (gender === 'male') male = preferred;
    else {
      female = preferred;
      male = preferred;
    }
  }

  const chosen = [female, male].filter(Boolean);
  const quality = chosen.every((v) => normalizeLang(v.lang) === 'en-gb') ? 'en-GB' : 'en';
  return { female, male, quality };
}

/**
 * Splits text into chunks of at most `maxChars` characters: by sentences, then by commas, then by words.
 * Words are never cut (Chrome stops reading long utterances). A word longer than the limit stays whole.
 * @param {string} text
 * @param {number} [maxChars]
 * @returns {string[]}
 */
export function chunkText(text, maxChars = 180) {
  const clean = String(text ?? '').replace(/\s+/g, ' ').trim();
  if (!clean) return [];

  const pack = (pieces) => {
    const out = [];
    let current = '';
    for (const piece of pieces) {
      if (!current) current = piece;
      else if (current.length + 1 + piece.length <= maxChars) current = `${current} ${piece}`;
      else {
        out.push(current);
        current = piece;
      }
    }
    if (current) out.push(current);
    return out;
  };
  const splitLong = (piece) => {
    if (piece.length <= maxChars) return [piece];
    const byComma = piece.split(/(?<=,)\s+/);
    if (byComma.length > 1) return byComma.flatMap((p) => (p.length > maxChars ? pack(p.split(' ')) : [p]));
    return pack(piece.split(' '));
  };

  const sentences = clean.split(/(?<=[.!?…])\s+/);
  return pack(sentences.flatMap(splitLong));
}

/** Player that is speaking right now: starting another one stops it. @type {{ halt: () => void } | null} */
let activePlayer = null;

const PAUSE_BETWEEN_CHUNKS_MS = 120;
const PAUSE_BETWEEN_SPEAKERS_MS = 700;

/**
 * Turns a script into the list of utterances to speak.
 * @param {{ speaker: string, voice?: 'female'|'male', text: string }[]} turns
 * @param {{ female: any, male: any }} voices  result of `pickVoices`
 * @param {{ rate?: number, maxChars?: number }} options
 * @returns {{ text: string, voice: any, rate: number, pitch: number, lang: string, pauseAfterMs: number, turnIndex: number, chunkIndex: number, speaker: string }[]}
 */
export function buildQueue(turns, voices, { rate = 1, maxChars = 180 } = {}) {
  const shared = Boolean(voices.female) && voices.female === voices.male;
  const queue = [];
  turns.forEach((turn, turnIndex) => {
    const isMale = turn.voice === 'male';
    const chunks = chunkText(turn.text, maxChars);
    chunks.forEach((text, chunkIndex) => {
      const lastOfTurn = chunkIndex === chunks.length - 1;
      queue.push({
        text,
        voice: (isMale ? voices.male : voices.female) ?? null,
        rate,
        pitch: shared ? (isMale ? 0.8 : 1.05) : 1,
        lang: 'en-GB',
        pauseAfterMs: lastOfTurn ? PAUSE_BETWEEN_SPEAKERS_MS : PAUSE_BETWEEN_CHUNKS_MS,
        turnIndex,
        chunkIndex,
        speaker: turn.speaker,
      });
    });
  });
  if (queue.length) queue[queue.length - 1].pauseAfterMs = 0;
  return queue;
}

/**
 * @typedef {{ status: 'idle'|'playing'|'ended'|'error', index?: number, total?: number, turnIndex?: number, chunkIndex?: number, speaker?: string, error?: string }} SpeechState
 */

/**
 * Sequencer over `speechSynthesis`. `play(queue, { from, to })` plays that inclusive range of the queue (default:
 * all of it; indexes in `onState` stay absolute) and resolves with `'ended'`, `'stopped'` (stop or a new play)
 * or `'error'`. Starting any player stops the one that was playing (global registry). Callbacks of a cancelled run are ignored, including the "canceled" error that `cancel()` causes.
 *
 * @param {{ synth?: any, Utterance?: any, onState?: (state: SpeechState) => void }} options
 */
export function createSpeechPlayer({ synth = globalThis.speechSynthesis, Utterance = globalThis.SpeechSynthesisUtterance, onState = () => {} } = {}) {
  const supported = Boolean(synth && Utterance);
  /** @type {{ resolve: (status: string) => void, timer: any } | null} */
  let current = null;

  const finish = (run, status, state) => {
    if (current !== run) return;
    clearTimeout(run.timer);
    current = null;
    if (activePlayer === handle) activePlayer = null;
    onState(state);
    run.resolve(status);
  };

  function stop() {
    const run = current;
    if (run) {
      clearTimeout(run.timer);
      current = null;
      if (activePlayer === handle) activePlayer = null;
      synth?.cancel?.();
      onState({ status: 'idle' });
      run.resolve('stopped');
    } else {
      synth?.cancel?.();
    }
  }

  /** Stops this player only if it is playing (used by the global registry). */
  const halt = () => {
    if (current) stop();
  };
  const handle = { halt };

  /**
   * @param {ReturnType<typeof buildQueue>} queue
   * @param {{ from?: number, to?: number }} [range]  inclusive; defaults to the whole queue
   */
  function play(queue, { from = 0, to = queue.length - 1 } = {}) {
    if (activePlayer && activePlayer !== handle) activePlayer.halt();
    if (current) {
      const previous = current;
      clearTimeout(previous.timer);
      current = null;
      previous.resolve('stopped');
    }
    if (!supported) {
      onState({ status: 'error', error: 'unsupported' });
      return Promise.resolve('error');
    }
    synth.cancel();
    const first = Math.max(0, from);
    const last = Math.min(queue.length - 1, to);
    if (!queue.length || first > last) {
      onState({ status: 'ended' });
      return Promise.resolve('ended');
    }
    return new Promise((resolve) => {
      const run = { resolve, timer: null };
      current = run;
      activePlayer = handle;
      const speakAt = (index) => {
        if (current !== run) return;
        const item = queue[index];
        const utterance = new Utterance(item.text);
        if (item.voice) utterance.voice = item.voice;
        utterance.rate = item.rate;
        utterance.pitch = item.pitch;
        utterance.lang = item.lang;
        utterance.onend = () => {
          if (current !== run) return;
          if (index === last) finish(run, 'ended', { status: 'ended', index, total: queue.length });
          else if (item.pauseAfterMs > 0) run.timer = setTimeout(() => speakAt(index + 1), item.pauseAfterMs);
          else speakAt(index + 1);
        };
        utterance.onerror = (event) => {
          if (current !== run) return;
          if (event?.error === 'canceled' || event?.error === 'interrupted') return;
          finish(run, 'error', { status: 'error', error: event?.error ?? 'unknown' });
        };
        onState({ status: 'playing', index, total: queue.length, turnIndex: item.turnIndex, chunkIndex: item.chunkIndex, speaker: item.speaker });
        synth.speak(utterance);
      };
      speakAt(first);
    });
  }

  return { play, stop, supported };
}
