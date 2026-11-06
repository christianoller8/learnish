import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { buildQueue, chunkText, createSpeechPlayer, genderOfVoice, pickVoices } from './tts.js';

const v = (name, lang, extra = {}) => ({ name, lang, voiceURI: name, localService: true, default: false, ...extra });

describe('genderOfVoice', () => {
  it('knows common English voice names', () => {
    expect(genderOfVoice('Microsoft Hazel - English (United Kingdom)')).toBe('female');
    expect(genderOfVoice('Microsoft George - English (United Kingdom)')).toBe('male');
    expect(genderOfVoice('Google UK English Female')).toBe('female');
    expect(genderOfVoice('Google UK English Male')).toBe('male');
    expect(genderOfVoice('Microsoft Ryan Online (Natural) - English (United Kingdom)')).toBe('male');
    expect(genderOfVoice('Some Robot Voice')).toBeNull();
  });
});

describe('pickVoices', () => {
  it('prefers en-GB natural/online voices over local ones', () => {
    const picked = pickVoices([
      v('Microsoft Hazel - English (United Kingdom)', 'en-GB'),
      v('Microsoft Sonia Online (Natural) - English (United Kingdom)', 'en-GB', { localService: false }),
      v('Microsoft George - English (United Kingdom)', 'en-GB'),
      v('Microsoft Ryan Online (Natural) - English (United Kingdom)', 'en-GB', { localService: false }),
      v('Microsoft Zira - English (United States)', 'en-US'),
    ]);
    expect(picked.female?.name).toContain('Sonia');
    expect(picked.male?.name).toContain('Ryan');
    expect(picked.quality).toBe('en-GB');
  });

  it('falls back to local en-GB, then Google UK, then any English voice', () => {
    expect(pickVoices([v('Microsoft Hazel - English (United Kingdom)', 'en-GB'), v('Microsoft George - English (United Kingdom)', 'en-GB')]).male?.name).toContain('George');
    const google = pickVoices([v('Google UK English Female', 'en-GB'), v('Google UK English Male', 'en-GB'), v('Microsoft Zira', 'en-US')]);
    expect(google.female?.name).toBe('Google UK English Female');
    expect(google.male?.name).toBe('Google UK English Male');
    const american = pickVoices([v('Microsoft Zira - English (United States)', 'en-US'), v('Microsoft David - English (United States)', 'en-US')]);
    expect(american.quality).toBe('en');
    expect(american.female?.name).toContain('Zira');
    expect(american.male?.name).toContain('David');
  });

  it('accepts Android style language tags (en_GB)', () => {
    expect(pickVoices([v('English UK', 'en_GB')]).quality).toBe('en-GB');
  });

  it('uses one voice for both speakers when only one exists', () => {
    const picked = pickVoices([v('Microsoft Hazel - English (United Kingdom)', 'en-GB')]);
    expect(picked.female).toBe(picked.male);
  });

  it('reports no English voice at all', () => {
    expect(pickVoices([v('Microsoft Helena - Spanish (Spain)', 'es-ES')])).toEqual({ female: null, male: null, quality: 'none' });
    expect(pickVoices([])).toEqual({ female: null, male: null, quality: 'none' });
    expect(pickVoices(undefined)).toEqual({ female: null, male: null, quality: 'none' });
  });

  it('honours the voice chosen in Settings for its own gender', () => {
    const voices = [v('Microsoft Hazel - English (United Kingdom)', 'en-GB'), v('Microsoft Susan - English (United Kingdom)', 'en-GB'), v('Microsoft George - English (United Kingdom)', 'en-GB')];
    const picked = pickVoices(voices, 'Microsoft Susan - English (United Kingdom)');
    expect(picked.female?.name).toContain('Susan');
    expect(picked.male?.name).toContain('George');
  });
});

describe('chunkText', () => {
  it('splits into sentences within the limit and never cuts a word', () => {
    const text = 'I signed up for the cooking course last month. It was excellent value for money! The teacher was patient, and by the end I could prepare a whole meal for my family.';
    const chunks = chunkText(text, 80);
    expect(chunks.length).toBeGreaterThan(1);
    expect(chunks.join(' ')).toBe(text);
    for (const chunk of chunks) expect(chunk.length).toBeLessThanOrEqual(80);
  });
  it('keeps short text as one chunk', () => {
    expect(chunkText('Hello there.', 180)).toEqual(['Hello there.']);
  });
  it('splits a very long sentence at commas, then at spaces', () => {
    const long = 'one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen twenty';
    const chunks = chunkText(long, 40);
    expect(chunks.join(' ')).toBe(long);
    for (const chunk of chunks) {
      expect(chunk.length).toBeLessThanOrEqual(40);
      expect(chunk).not.toMatch(/^\s|\s$/);
    }
    const withCommas = 'First we went to the market, then we visited the old castle, and finally we had dinner by the river.';
    const parts = chunkText(withCommas, 50);
    expect(parts.join(' ')).toBe(withCommas);
    expect(parts[0].endsWith(',')).toBe(true);
  });
  it('keeps a word longer than the limit whole', () => {
    expect(chunkText('Supercalifragilisticexpialidocious', 10)).toEqual(['Supercalifragilisticexpialidocious']);
  });
  it('ignores empty text', () => {
    expect(chunkText('', 100)).toEqual([]);
    expect(chunkText('   ', 100)).toEqual([]);
  });
});

describe('buildQueue', () => {
  const female = v('Hazel', 'en-GB');
  const male = v('George', 'en-GB');
  const voices = { female, male, quality: 'en-GB' };
  const turns = [
    { speaker: 'Woman', voice: 'female', text: 'Hello. How are you?' },
    { speaker: 'Man', voice: 'male', text: 'Fine, thanks.' },
  ];
  it('assigns the voice by gender, keeps the rate and pauses longer between speakers', () => {
    const queue = buildQueue(turns, voices, { rate: 0.85, maxChars: 8 });
    expect(queue.length).toBeGreaterThan(2);
    expect(queue.every((q) => q.rate === 0.85)).toBe(true);
    expect(queue[0].voice).toBe(female);
    expect(queue.at(-1).voice).toBe(male);
    const lastOfFirst = queue.filter((q) => q.turnIndex === 0).at(-1);
    const firstOfFirst = queue.find((q) => q.turnIndex === 0);
    expect(lastOfFirst.pauseAfterMs).toBeGreaterThan(firstOfFirst.pauseAfterMs);
    expect(queue.at(-1).pauseAfterMs).toBe(0);
  });
  it('lowers the pitch of the male voice when both speakers share one voice', () => {
    const shared = { female, male: female, quality: 'en-GB' };
    const queue = buildQueue(turns, shared, { rate: 1 });
    const man = queue.find((q) => q.speaker === 'Man');
    const woman = queue.find((q) => q.speaker === 'Woman');
    expect(man.pitch).toBeLessThan(woman.pitch);
  });
  it('defaults an unknown voice tag to the female voice and an unknown rate to 1', () => {
    const queue = buildQueue([{ speaker: 'X', text: 'Hi there.' }], voices, {});
    expect(queue[0].voice).toBe(female);
    expect(queue[0].rate).toBe(1);
  });
  it('carries the language for the utterance', () => {
    expect(buildQueue(turns, voices, { rate: 1 })[0].lang).toBe('en-GB');
  });
  it('numbers the chunks inside each turn', () => {
    const queue = buildQueue(turns, voices, { rate: 1, maxChars: 8 });
    const first = queue.filter((q) => q.turnIndex === 0).map((q) => q.chunkIndex);
    expect(first.length).toBeGreaterThan(1);
    expect(first).toEqual(first.map((_, i) => i));
    expect(queue.filter((q) => q.turnIndex === 1)[0].chunkIndex).toBe(0);
  });
});

describe('createSpeechPlayer', () => {
  class FakeUtterance {
    constructor(text) {
      this.text = text;
    }
  }
  function makeSynth() {
    const spoken = [];
    return {
      spoken,
      speaking: false,
      cancel: vi.fn(function cancel() {
        this.speaking = false;
      }),
      speak: vi.fn(function speak(utterance) {
        spoken.push(utterance);
      }),
      finish(index = spoken.length - 1) {
        spoken[index].onend?.({});
      },
      fail(index = spoken.length - 1, error = 'synthesis-failed') {
        spoken[index].onerror?.({ error });
      },
    };
  }

  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  const queue = [
    { text: 'One.', voice: { name: 'A' }, rate: 1, pitch: 1, lang: 'en-GB', pauseAfterMs: 300, turnIndex: 0, speaker: 'Woman' },
    { text: 'Two.', voice: { name: 'B' }, rate: 0.85, pitch: 1, lang: 'en-GB', pauseAfterMs: 0, turnIndex: 1, speaker: 'Man' },
  ];

  it('speaks the queue in order with the pause between items, then reports the end', async () => {
    const synth = makeSynth();
    const states = [];
    const player = createSpeechPlayer({ synth, Utterance: FakeUtterance, onState: (s) => states.push(s) });
    const done = player.play(queue);
    expect(synth.spoken).toHaveLength(1);
    expect(synth.spoken[0]).toMatchObject({ text: 'One.', voice: { name: 'A' }, rate: 1, lang: 'en-GB' });
    synth.finish(0);
    expect(synth.spoken).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(300);
    expect(synth.spoken).toHaveLength(2);
    expect(synth.spoken[1].rate).toBe(0.85);
    synth.finish(1);
    await expect(done).resolves.toBe('ended');
    expect(states.map((s) => s.status)).toEqual(['playing', 'playing', 'ended']);
    expect(states[1]).toMatchObject({ index: 1, total: 2, speaker: 'Man' });
  });

  it('stop cancels the synth and resolves as stopped', async () => {
    const synth = makeSynth();
    const states = [];
    const player = createSpeechPlayer({ synth, Utterance: FakeUtterance, onState: (s) => states.push(s) });
    const done = player.play(queue);
    player.stop();
    await expect(done).resolves.toBe('stopped');
    expect(synth.cancel).toHaveBeenCalled();
    expect(states.at(-1).status).toBe('idle');
    // A late "end" from the cancelled utterance must not start the next item.
    synth.finish(0);
    await vi.advanceTimersByTimeAsync(1000);
    expect(synth.spoken).toHaveLength(1);
  });

  it('replaying cancels the previous run (repetir = cancel + play)', async () => {
    const synth = makeSynth();
    const player = createSpeechPlayer({ synth, Utterance: FakeUtterance, onState: () => {} });
    const first = player.play(queue);
    const second = player.play(queue);
    await expect(first).resolves.toBe('stopped');
    expect(synth.spoken).toHaveLength(2);
    synth.finish(1);
    await vi.advanceTimersByTimeAsync(300);
    synth.finish(2);
    await expect(second).resolves.toBe('ended');
  });

  it('ignores the interruption error that cancel() causes and reports real errors', async () => {
    const synth = makeSynth();
    const states = [];
    const player = createSpeechPlayer({ synth, Utterance: FakeUtterance, onState: (s) => states.push(s) });
    const done = player.play(queue);
    synth.fail(0, 'synthesis-failed');
    await expect(done).resolves.toBe('error');
    expect(states.at(-1)).toMatchObject({ status: 'error' });

    const synth2 = makeSynth();
    const states2 = [];
    const player2 = createSpeechPlayer({ synth: synth2, Utterance: FakeUtterance, onState: (s) => states2.push(s) });
    const done2 = player2.play(queue);
    player2.stop();
    synth2.fail(0, 'canceled');
    await expect(done2).resolves.toBe('stopped');
    expect(states2.some((s) => s.status === 'error')).toBe(false);
  });

  it('works without speechSynthesis: play reports an error and stop is harmless', async () => {
    const player = createSpeechPlayer({ synth: null, onState: () => {} });
    await expect(player.play(queue)).resolves.toBe('error');
    expect(() => player.stop()).not.toThrow();
    expect(player.supported).toBe(false);
  });

  it('resolves an empty queue as ended', async () => {
    const player = createSpeechPlayer({ synth: makeSynth(), Utterance: FakeUtterance, onState: () => {} });
    await expect(player.play([])).resolves.toBe('ended');
  });

  describe('chunk index and ranges', () => {
    const q = [0, 1, 2, 3].map((i) => ({ text: `S${i}.`, voice: null, rate: 1, pitch: 1, lang: 'en-GB', pauseAfterMs: 0, turnIndex: i < 2 ? 0 : 1, chunkIndex: i % 2, speaker: 'X' }));

    it('includes chunkIndex in the playing state', () => {
      const synth = makeSynth();
      const states = [];
      const player = createSpeechPlayer({ synth, Utterance: FakeUtterance, onState: (s) => states.push(s) });
      player.play(q);
      synth.finish(0);
      expect(states[0]).toMatchObject({ status: 'playing', index: 0, turnIndex: 0, chunkIndex: 0 });
      expect(states[1]).toMatchObject({ status: 'playing', index: 1, turnIndex: 0, chunkIndex: 1 });
    });

    it('plays only the from..to range and keeps absolute indexes', async () => {
      const synth = makeSynth();
      const states = [];
      const player = createSpeechPlayer({ synth, Utterance: FakeUtterance, onState: (s) => states.push(s) });
      const done = player.play(q, { from: 1, to: 2 });
      expect(synth.spoken.map((u) => u.text)).toEqual(['S1.']);
      synth.finish(0);
      expect(synth.spoken.map((u) => u.text)).toEqual(['S1.', 'S2.']);
      synth.finish(1);
      await expect(done).resolves.toBe('ended');
      expect(states.filter((s) => s.status === 'playing').map((s) => s.index)).toEqual([1, 2]);
      expect(states.at(-1)).toMatchObject({ status: 'ended', index: 2, total: 4 });
    });

    it('plays a single item for from === to (repeat sentence)', async () => {
      const synth = makeSynth();
      const player = createSpeechPlayer({ synth, Utterance: FakeUtterance, onState: () => {} });
      const done = player.play(q, { from: 3, to: 3 });
      synth.finish(0);
      await expect(done).resolves.toBe('ended');
      expect(synth.spoken.map((u) => u.text)).toEqual(['S3.']);
    });

    it('clamps an out-of-range window and ends when it is empty', async () => {
      const synth = makeSynth();
      const player = createSpeechPlayer({ synth, Utterance: FakeUtterance, onState: () => {} });
      await expect(player.play(q, { from: 9, to: 12 })).resolves.toBe('ended');
      expect(synth.spoken).toHaveLength(0);
    });
  });

  describe('global registry', () => {
    it('starting a second player stops the first one', async () => {
      const synthA = makeSynth();
      const synthB = makeSynth();
      const statesA = [];
      const a = createSpeechPlayer({ synth: synthA, Utterance: FakeUtterance, onState: (s) => statesA.push(s) });
      const b = createSpeechPlayer({ synth: synthB, Utterance: FakeUtterance, onState: () => {} });
      const doneA = a.play(queue);
      const doneB = b.play(queue);
      await expect(doneA).resolves.toBe('stopped');
      expect(statesA.at(-1).status).toBe('idle');
      synthB.finish(0);
      await vi.advanceTimersByTimeAsync(300);
      synthB.finish(1);
      await expect(doneB).resolves.toBe('ended');
    });

    it('a finished player leaves nothing to stop', async () => {
      const synthA = makeSynth();
      const a = createSpeechPlayer({ synth: synthA, Utterance: FakeUtterance, onState: () => {} });
      const doneA = a.play([queue[1]]);
      synthA.finish(0);
      await expect(doneA).resolves.toBe('ended');
      const b = createSpeechPlayer({ synth: makeSynth(), Utterance: FakeUtterance, onState: () => {} });
      b.play(queue);
      expect(synthA.cancel).toHaveBeenCalledTimes(1);
    });
  });
});
