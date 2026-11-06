import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanSpeechText, useSpeech } from './useSpeech.js';

describe('cleanSpeechText', () => {
  it('drops markdown emphasis and gap markers and collapses spaces', () => {
    expect(cleanSpeechText('She **really** likes *tea* ___ a lot.')).toBe('She really likes tea a lot.');
    expect(cleanSpeechText('  one   two ')).toBe('one two');
    expect(cleanSpeechText(undefined)).toBe('');
  });
});

describe('useSpeech', () => {
  class FakeUtterance {
    constructor(text) {
      this.text = text;
    }
  }
  let synth;

  beforeEach(() => {
    localStorage.clear();
    synth = {
      spoken: [],
      cancel: vi.fn(),
      speak: vi.fn((u) => synth.spoken.push(u)),
      getVoices: () => [
        { name: 'Microsoft Hazel - English (United Kingdom)', lang: 'en-GB', voiceURI: 'hazel' },
        { name: 'Microsoft George - English (United Kingdom)', lang: 'en-GB', voiceURI: 'george' },
      ],
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    };
    vi.stubGlobal('speechSynthesis', synth);
    vi.stubGlobal('SpeechSynthesisUtterance', FakeUtterance);
    window.speechSynthesis = synth;
    window.SpeechSynthesisUtterance = FakeUtterance;
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    delete window.speechSynthesis;
    delete window.SpeechSynthesisUtterance;
  });

  it('reports availability when an English voice exists', () => {
    const { result } = renderHook(() => useSpeech());
    expect(result.current).toMatchObject({ supported: true, ready: true, available: true, speaking: false });
  });

  it('speaks cleaned text, toggles speaking and resolves ended', async () => {
    const { result } = renderHook(() => useSpeech());
    let promise;
    act(() => {
      promise = result.current.speak('The **word** ___', { voice: 'male' });
    });
    expect(result.current.speaking).toBe(true);
    expect(synth.spoken[0].text).toBe('The word');
    expect(synth.spoken[0].voice.name).toContain('George');
    await act(async () => {
      synth.spoken[0].onend({});
      await expect(promise).resolves.toBe('ended');
    });
    expect(result.current.speaking).toBe(false);
  });

  it('uses the saved Listening rate unless one is given', () => {
    localStorage.setItem('learnish.listening.rate', '0.85');
    const { result } = renderHook(() => useSpeech());
    act(() => {
      result.current.speak('Hello');
    });
    expect(synth.spoken[0].rate).toBe(0.85);
    act(() => {
      result.current.speak('Hello again', { rate: 1 });
    });
    expect(synth.spoken[1].rate).toBe(1);
  });

  it('stop resolves the pending speech as stopped', async () => {
    const { result } = renderHook(() => useSpeech());
    let promise;
    act(() => {
      promise = result.current.speak('Hello');
    });
    act(() => result.current.stop());
    await expect(promise).resolves.toBe('stopped');
    expect(result.current.speaking).toBe(false);
  });

  it('stops speaking when the component unmounts', () => {
    const { result, unmount } = renderHook(() => useSpeech());
    act(() => {
      result.current.speak('Hello');
    });
    const cancels = synth.cancel.mock.calls.length;
    unmount();
    expect(synth.cancel.mock.calls.length).toBeGreaterThan(cancels);
  });

  it('is unavailable without speechSynthesis and speak resolves as error', async () => {
    vi.unstubAllGlobals();
    delete window.speechSynthesis;
    delete window.SpeechSynthesisUtterance;
    const { result } = renderHook(() => useSpeech());
    expect(result.current).toMatchObject({ supported: false, available: false });
    await expect(result.current.speak('Hello')).resolves.toBe('error');
  });

  it('ignores empty text', async () => {
    const { result } = renderHook(() => useSpeech());
    await expect(result.current.speak('  **  ')).resolves.toBe('ended');
    expect(synth.spoken).toHaveLength(0);
  });
});
