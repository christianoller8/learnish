import { describe, expect, it, vi } from 'vitest';
import { createSoundEngine } from './engine.js';
import { MASTER_GAIN, getRecipe } from './recipes.js';

/** Minimal AudioContext double that records every node it creates. */
function makeFakeContext() {
  const created = { oscillators: [], gains: [], sources: [], filters: [] };
  const param = () => ({
    value: 0,
    setValueAtTime: vi.fn(),
    linearRampToValueAtTime: vi.fn(),
    exponentialRampToValueAtTime: vi.fn(),
    setTargetAtTime: vi.fn(),
  });
  class FakeContext {
    constructor() {
      this.currentTime = 10;
      this.sampleRate = 8000;
      this.state = 'suspended';
      this.destination = { kind: 'destination' };
      this.resume = vi.fn(async () => {
        this.state = 'running';
      });
      this.close = vi.fn(async () => {
        this.state = 'closed';
      });
      FakeContext.instances.push(this);
    }
    createGain() {
      const node = { gain: param(), connect: vi.fn(), disconnect: vi.fn() };
      created.gains.push(node);
      return node;
    }
    createOscillator() {
      const node = { type: 'sine', frequency: param(), connect: vi.fn(), disconnect: vi.fn(), start: vi.fn(), stop: vi.fn(), onended: null };
      created.oscillators.push(node);
      return node;
    }
    createBuffer(channels, length) {
      return { getChannelData: () => new Float32Array(length), length };
    }
    createBufferSource() {
      const node = { buffer: null, connect: vi.fn(), disconnect: vi.fn(), start: vi.fn(), stop: vi.fn(), onended: null };
      created.sources.push(node);
      return node;
    }
    createBiquadFilter() {
      const node = { type: 'lowpass', frequency: param(), Q: param(), connect: vi.fn(), disconnect: vi.fn() };
      created.filters.push(node);
      return node;
    }
  }
  FakeContext.instances = [];
  return { FakeContext, created };
}

describe('createSoundEngine', () => {
  it('reports unsupported without an AudioContext and never throws', () => {
    const engine = createSoundEngine({ AudioContextCtor: null });
    expect(engine.supported).toBe(false);
    expect(() => engine.unlock()).not.toThrow();
    expect(engine.play('correct')).toBe(false);
    expect(() => engine.close()).not.toThrow();
  });

  it('is silent until unlock() and creates the context lazily', () => {
    const { FakeContext, created } = makeFakeContext();
    const engine = createSoundEngine({ AudioContextCtor: FakeContext });
    expect(engine.supported).toBe(true);
    expect(FakeContext.instances).toHaveLength(0);
    expect(engine.play('correct')).toBe(false);
    expect(created.oscillators).toHaveLength(0);

    engine.unlock();
    expect(FakeContext.instances).toHaveLength(1);
    expect(FakeContext.instances[0].resume).toHaveBeenCalled();
    engine.unlock();
    expect(FakeContext.instances).toHaveLength(1);
  });

  it('starts one oscillator per tone step with the recipe waveform, frequency and timing', () => {
    const { FakeContext, created } = makeFakeContext();
    const engine = createSoundEngine({ AudioContextCtor: FakeContext });
    engine.unlock();
    expect(engine.play('correct')).toBe(true);
    const steps = getRecipe('correct', false);
    expect(created.oscillators).toHaveLength(steps.length);
    created.oscillators.forEach((osc, i) => {
      expect(osc.type).toBe(steps[i].wave);
      expect(osc.frequency.setValueAtTime).toHaveBeenCalledWith(steps[i].from, 10 + steps[i].at);
      expect(osc.start).toHaveBeenCalledWith(10 + steps[i].at);
      expect(osc.stop).toHaveBeenCalled();
      expect(osc.stop.mock.calls[0][0]).toBeGreaterThan(10 + steps[i].at + steps[i].dur - 1e-9);
    });
  });

  it('glides the frequency when a step has a target (wrong: 220 -> 180)', () => {
    const { FakeContext, created } = makeFakeContext();
    const engine = createSoundEngine({ AudioContextCtor: FakeContext });
    engine.unlock();
    engine.play('wrong');
    const ramp = created.oscillators[0].frequency;
    expect(ramp.setValueAtTime).toHaveBeenCalledWith(220, 10);
    const targets = [...ramp.linearRampToValueAtTime.mock.calls, ...ramp.exponentialRampToValueAtTime.mock.calls];
    expect(targets.some(([value]) => value === 180)).toBe(true);
  });

  it('plays noise steps through a filter (sticker)', () => {
    const { FakeContext, created } = makeFakeContext();
    const engine = createSoundEngine({ AudioContextCtor: FakeContext });
    engine.unlock();
    engine.play('sticker');
    expect(created.sources).toHaveLength(1);
    expect(created.filters).toHaveLength(1);
    expect(created.sources[0].start).toHaveBeenCalled();
    expect(created.oscillators).toHaveLength(1);
  });

  it('keeps the master gain at 0.12', () => {
    const { FakeContext, created } = makeFakeContext();
    const engine = createSoundEngine({ AudioContextCtor: FakeContext });
    engine.unlock();
    engine.play('partial');
    const master = created.gains[0];
    expect(master.gain.value === MASTER_GAIN || master.gain.setValueAtTime.mock.calls.some(([v]) => v === MASTER_GAIN)).toBe(true);
    expect(master.connect).toHaveBeenCalledWith(FakeContext.instances[0].destination);
  });

  it('uses the reduced recipe when asked', () => {
    const { FakeContext, created } = makeFakeContext();
    const engine = createSoundEngine({ AudioContextCtor: FakeContext });
    engine.unlock();
    engine.play('levelUp', { reduced: true });
    expect(created.oscillators).toHaveLength(getRecipe('levelUp', true).length);
    expect(created.oscillators).toHaveLength(2);
  });

  it('refuses unknown sounds', () => {
    const { FakeContext } = makeFakeContext();
    const engine = createSoundEngine({ AudioContextCtor: FakeContext });
    engine.unlock();
    expect(engine.play('nope')).toBe(false);
  });

  it('resumes a suspended context before playing', () => {
    const { FakeContext } = makeFakeContext();
    const engine = createSoundEngine({ AudioContextCtor: FakeContext });
    engine.unlock();
    FakeContext.instances[0].state = 'suspended';
    engine.play('correct');
    expect(FakeContext.instances[0].resume).toHaveBeenCalledTimes(2);
  });

  it('close() releases the context and blocks until the next unlock()', () => {
    const { FakeContext } = makeFakeContext();
    const engine = createSoundEngine({ AudioContextCtor: FakeContext });
    engine.unlock();
    engine.close();
    expect(FakeContext.instances[0].close).toHaveBeenCalled();
    expect(engine.play('correct')).toBe(false);
    engine.unlock();
    expect(FakeContext.instances).toHaveLength(2);
  });

  it('survives a context that throws on creation', () => {
    class Broken {
      constructor() {
        throw new Error('blocked');
      }
    }
    const engine = createSoundEngine({ AudioContextCtor: Broken });
    expect(() => engine.unlock()).not.toThrow();
    expect(engine.play('correct')).toBe(false);
  });
});
