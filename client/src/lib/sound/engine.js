import { MASTER_GAIN, getRecipe } from './recipes.js';

const ATTACK_S = 0.008;
const RELEASE_S = 0.02;

/**
 * WebAudio synthesizer for the optional sounds (MEJORAS R14). No audio files. The context is created on
 * `unlock()` (first user gesture); before that, `play()` is silent and returns false.
 *
 * @param {{ AudioContextCtor?: (new () => any) | null }} [options]  injectable for tests
 */
export function createSoundEngine({ AudioContextCtor = globalThis.AudioContext ?? globalThis.webkitAudioContext } = {}) {
  const supported = typeof AudioContextCtor === 'function';
  let ctx = null;
  let master = null;
  let noiseBuffer = null;

  function ensureContext() {
    if (ctx) return ctx;
    if (!supported) return null;
    try {
      ctx = new AudioContextCtor();
      master = ctx.createGain();
      master.gain.value = MASTER_GAIN;
      master.connect(ctx.destination);
    } catch {
      ctx = null;
      master = null;
    }
    return ctx;
  }

  const resume = () => {
    try {
      const pending = ctx?.resume?.();
      pending?.catch?.(() => {});
    } catch {
      /* the browser may refuse before a gesture */
    }
  };

  function getNoise() {
    if (!noiseBuffer) {
      const length = Math.max(1, Math.floor(ctx.sampleRate * 0.1));
      noiseBuffer = ctx.createBuffer(1, length, ctx.sampleRate);
      const data = noiseBuffer.getChannelData(0);
      for (let i = 0; i < data.length; i += 1) data[i] = Math.random() * 2 - 1;
    }
    return noiseBuffer;
  }

  /** Envelope: quick attack, hold, short release, so notes do not click. */
  function envelope(at, dur, peak) {
    const gain = ctx.createGain();
    const release = Math.min(RELEASE_S, dur / 2);
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.linearRampToValueAtTime(peak, at + Math.min(ATTACK_S, dur / 2));
    gain.gain.setValueAtTime(peak, at + dur - release);
    gain.gain.linearRampToValueAtTime(0.0001, at + dur);
    gain.connect(master);
    return gain;
  }

  function playStep(step, origin) {
    const at = origin + step.at;
    const peak = step.gain ?? 1;
    const env = envelope(at, step.dur, peak);
    const end = at + step.dur + RELEASE_S;
    if (step.kind === 'noise') {
      const source = ctx.createBufferSource();
      source.buffer = getNoise();
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(step.filter, at);
      source.connect(filter);
      filter.connect(env);
      source.start(at);
      source.stop(end);
      source.onended = () => {
        source.disconnect?.();
        filter.disconnect?.();
        env.disconnect?.();
      };
      return;
    }
    const osc = ctx.createOscillator();
    osc.type = step.wave;
    osc.frequency.setValueAtTime(step.from, at);
    if (step.to !== undefined) osc.frequency.linearRampToValueAtTime(step.to, at + step.dur);
    osc.connect(env);
    osc.start(at);
    osc.stop(end);
    osc.onended = () => {
      osc.disconnect?.();
      env.disconnect?.();
    };
  }

  return {
    supported,
    /** Call from a user gesture (pointerdown / keydown). Idempotent. */
    unlock() {
      if (!ensureContext()) return;
      resume();
    },
    /**
     * @param {string} name  one of `SOUND_NAMES`
     * @param {{ reduced?: boolean }} [options]
     * @returns {boolean} whether the sound was scheduled
     */
    play(name, { reduced = false } = {}) {
      if (!ctx) return false;
      const steps = getRecipe(name, reduced);
      if (steps.length === 0) return false;
      if (ctx.state === 'suspended') resume();
      const origin = ctx.currentTime;
      try {
        for (const step of steps) playStep(step, origin);
      } catch {
        return false;
      }
      return true;
    },
    /** Releases the audio context; the next `unlock()` creates a new one. */
    close() {
      const closing = ctx;
      ctx = null;
      master = null;
      noiseBuffer = null;
      try {
        closing?.close?.()?.catch?.(() => {});
      } catch {
        /* already closed */
      }
    },
  };
}
