import { describe, expect, it, vi } from 'vitest';
import { averageConfidence, createRecognition, initialRecognition, recognitionReducer, transcriptOf, wordCount } from './recognition.js';

const run = (events, from = initialRecognition) => events.reduce(recognitionReducer, from);

describe('recognitionReducer', () => {
  it('starts listening with a clean slate', () => {
    const state = run([{ type: 'start' }]);
    expect(state).toMatchObject({ status: 'listening', finals: [], interim: '', error: null });
  });

  it('shows what is being said and moves it to the finals when it settles', () => {
    let state = run([{ type: 'start' }, { type: 'interim', text: 'I think that' }]);
    expect(transcriptOf(state)).toBe('I think that');
    state = run([{ type: 'final', text: 'I think that the first photo', confidence: 0.9 }], state);
    expect(state.interim).toBe('');
    expect(state.finals).toEqual(['I think that the first photo']);
    expect(transcriptOf(state)).toBe('I think that the first photo');
  });

  it('accumulates the finals across the restarts of the browser session', () => {
    const state = run([
      { type: 'start' },
      { type: 'final', text: 'First part.', confidence: 0.8 },
      { type: 'end' },
      { type: 'final', text: 'Second part.', confidence: 0.6 },
    ]);
    expect(state.status).toBe('listening');
    expect(transcriptOf(state)).toBe('First part. Second part.');
    expect(averageConfidence(state)).toBe(0.7);
  });

  it('keeps what was heard but not settled when the session ends', () => {
    const state = run([{ type: 'start' }, { type: 'interim', text: 'unfinished words' }, { type: 'end' }]);
    expect(state.finals).toEqual(['unfinished words']);
    expect(state.interim).toBe('');
  });

  it('finishes on stop and ignores what arrives afterwards', () => {
    const state = run([{ type: 'start' }, { type: 'final', text: 'Done.', confidence: 1 }, { type: 'stop' }, { type: 'final', text: 'Late.', confidence: 1 }]);
    expect(state.status).toBe('final');
    expect(transcriptOf(state)).toBe('Done.');
  });

  it.each(['not-allowed', 'service-not-allowed', 'network', 'audio-capture'])('falls back to manual mode on %s', (code) => {
    const state = run([{ type: 'start' }, { type: 'final', text: 'Some words', confidence: 0.5 }, { type: 'error', code }]);
    expect(state).toMatchObject({ status: 'manual', error: code });
    expect(transcriptOf(state)).toBe('Some words');
  });

  it('ignores the harmless errors', () => {
    const state = run([{ type: 'start' }, { type: 'error', code: 'no-speech' }, { type: 'error', code: 'aborted' }]);
    expect(state.status).toBe('listening');
    expect(state.error).toBeNull();
  });

  it('does nothing while idle and resets on demand', () => {
    expect(run([{ type: 'final', text: 'x', confidence: 1 }]).finals).toEqual([]);
    expect(run([{ type: 'start' }, { type: 'final', text: 'x', confidence: 1 }, { type: 'reset' }])).toEqual(initialRecognition);
  });
});

describe('helpers', () => {
  it('has no confidence without finals or numbers', () => {
    expect(averageConfidence(run([{ type: 'start' }]))).toBeNull();
    expect(averageConfidence(run([{ type: 'start' }, { type: 'final', text: 'a', confidence: undefined }]))).toBeNull();
  });
  it('counts words separated by spaces', () => {
    expect(wordCount('  one  two three ')).toBe(3);
    expect(wordCount('')).toBe(0);
  });
});

/** Minimal SpeechRecognition double that records what the controller configures and does. */
function fakeCtor() {
  const instances = [];
  class FakeRecognition {
    constructor() {
      this.started = 0;
      this.stopped = 0;
      instances.push(this);
    }
    start() {
      this.started += 1;
    }
    stop() {
      this.stopped += 1;
    }
    abort() {
      this.stopped += 1;
      this.aborted = (this.aborted ?? 0) + 1;
    }
  }
  return { Ctor: FakeRecognition, instances };
}
const result = (items, resultIndex = 0) => ({ resultIndex, results: items.map(([transcript, isFinal, confidence = 0.9]) => Object.assign([{ transcript, confidence }], { isFinal })) });

describe('createRecognition', () => {
  it('is not supported without a constructor', () => {
    expect(createRecognition({ Ctor: null, onEvent: () => {} }).supported).toBe(false);
  });

  it('configures British English, continuous and interim results', () => {
    const { Ctor, instances } = fakeCtor();
    createRecognition({ Ctor, onEvent: () => {} }).start();
    expect(instances[0]).toMatchObject({ lang: 'en-GB', continuous: true, interimResults: true, started: 1 });
  });

  it('turns browser results into interim and final events', () => {
    const { Ctor, instances } = fakeCtor();
    const onEvent = vi.fn();
    createRecognition({ Ctor, onEvent }).start();
    instances[0].onresult(result([['Hello there', true, 0.8], ['how are', false]]));
    expect(onEvent).toHaveBeenCalledWith({ type: 'final', text: 'Hello there', confidence: 0.8 });
    expect(onEvent).toHaveBeenLastCalledWith({ type: 'interim', text: 'how are' });
  });

  it('only reads the results from resultIndex on', () => {
    const { Ctor, instances } = fakeCtor();
    const onEvent = vi.fn();
    createRecognition({ Ctor, onEvent }).start();
    instances[0].onresult(result([['Old one', true], ['New one', true]], 1));
    expect(onEvent.mock.calls.filter(([e]) => e.type === 'final').map(([e]) => e.text)).toEqual(['New one']);
  });

  it('restarts when the browser ends the session while the learner is still speaking', () => {
    const { Ctor, instances } = fakeCtor();
    const onEvent = vi.fn();
    createRecognition({ Ctor, onEvent }).start();
    instances[0].onresult(result([['Words', true]]));
    instances[0].onend();
    expect(instances).toHaveLength(2);
    expect(instances[1].started).toBe(1);
    expect(onEvent).toHaveBeenCalledWith({ type: 'end' });
  });

  it('does not restart after stop and reports the stop once the browser has ended', () => {
    const { Ctor, instances } = fakeCtor();
    const onEvent = vi.fn();
    const recognition = createRecognition({ Ctor, onEvent });
    recognition.start();
    recognition.stop();
    expect(instances[0].stopped).toBe(1);
    expect(onEvent).not.toHaveBeenCalledWith({ type: 'stop' });
    instances[0].onresult(result([['Late final', true]]));
    instances[0].onend();
    expect(instances).toHaveLength(1);
    expect(onEvent).toHaveBeenLastCalledWith({ type: 'stop' });
    expect(onEvent.mock.calls.map(([e]) => e.type)).toEqual(['final', 'interim', 'end', 'stop']);
  });

  it('reports the stop by itself if the browser never ends the session', () => {
    vi.useFakeTimers();
    const { Ctor } = fakeCtor();
    const onEvent = vi.fn();
    const recognition = createRecognition({ Ctor, onEvent });
    recognition.start();
    recognition.stop();
    vi.advanceTimersByTime(2000);
    expect(onEvent).toHaveBeenLastCalledWith({ type: 'stop' });
    vi.useRealTimers();
  });

  it('aborts the browser session and detaches its handlers when the grace period runs out', () => {
    vi.useFakeTimers();
    const { Ctor, instances } = fakeCtor();
    const recognition = createRecognition({ Ctor, onEvent: vi.fn() });
    recognition.start();
    recognition.stop();
    vi.advanceTimersByTime(2000);
    expect(instances[0].aborted).toBe(1);
    expect(instances[0].onresult).toBeNull();
    expect(instances[0].onerror).toBeNull();
    expect(instances[0].onend).toBeNull();
    vi.useRealTimers();
  });

  it('still reports the stop when the browser throws on stop()', () => {
    vi.useFakeTimers();
    const { Ctor, instances } = fakeCtor();
    const onEvent = vi.fn();
    const recognition = createRecognition({ Ctor, onEvent });
    recognition.start();
    instances[0].stop = () => {
      throw new Error('InvalidStateError');
    };
    expect(() => recognition.stop()).not.toThrow();
    vi.advanceTimersByTime(2000);
    expect(onEvent).toHaveBeenLastCalledWith({ type: 'stop' });
    vi.useRealTimers();
  });

  it('stops restarting after a blocking error', () => {
    const { Ctor, instances } = fakeCtor();
    const onEvent = vi.fn();
    createRecognition({ Ctor, onEvent }).start();
    instances[0].onerror({ error: 'not-allowed' });
    instances[0].onend();
    expect(instances).toHaveLength(1);
    expect(onEvent).toHaveBeenCalledWith({ type: 'error', code: 'not-allowed' });
  });

  it('gives up with an error when the browser keeps ending without hearing anything', () => {
    const { Ctor, instances } = fakeCtor();
    const onEvent = vi.fn();
    createRecognition({ Ctor, onEvent }).start();
    for (let i = 0; i < 12; i += 1) instances.at(-1).onend();
    expect(onEvent).toHaveBeenCalledWith({ type: 'error', code: 'network' });
    expect(instances.length).toBeLessThan(12);
  });
});
