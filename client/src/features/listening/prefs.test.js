import { afterEach, describe, expect, it, vi } from 'vitest';
import { RATE_KEY, VOICE_KEY, readListeningPrefs } from './prefs.js';

afterEach(() => vi.restoreAllMocks());

describe('readListeningPrefs', () => {
  it('defaults to automatic voice and normal speed', () => {
    expect(readListeningPrefs()).toEqual({ voiceURI: '', rate: 1 });
  });
  it('reads the voice and rate saved in Settings', () => {
    localStorage.setItem(VOICE_KEY, 'Microsoft Sonia Online (Natural)');
    localStorage.setItem(RATE_KEY, '0.85');
    expect(readListeningPrefs()).toEqual({ voiceURI: 'Microsoft Sonia Online (Natural)', rate: 0.85 });
  });
  it('ignores rates that are not offered', () => {
    localStorage.setItem(RATE_KEY, '3');
    expect(readListeningPrefs().rate).toBe(1);
  });
  it('survives blocked storage', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    expect(readListeningPrefs()).toEqual({ voiceURI: '', rate: 1 });
  });
});
