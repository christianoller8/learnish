import { renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  profile: { data: { sounds: true } },
  held: false,
  engine: { supported: true, unlock: vi.fn(), play: vi.fn(() => true), close: vi.fn() },
  reduced: false,
}));

vi.mock('../query/hooks.js', () => ({ useProfile: () => mocks.profile }));
vi.mock('../celebrations/bus.js', () => ({ isCelebrationHeld: () => mocks.held }));
vi.mock('./instance.js', () => ({ soundEngine: mocks.engine }));
vi.mock('../theme/preferences.js', () => ({ isReducedMotion: () => mocks.reduced }));

const { useSound, resetSoundThrottle } = await import('./useSound.js');

function setHidden(value) {
  Object.defineProperty(document, 'hidden', { configurable: true, get: () => value });
}

describe('useSound', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-11-06T10:00:00Z'));
    mocks.profile = { data: { sounds: true } };
    mocks.held = false;
    mocks.reduced = false;
    mocks.engine.play.mockClear();
    mocks.engine.play.mockReturnValue(true);
    setHidden(false);
    resetSoundThrottle();
  });
  afterEach(() => {
    vi.useRealTimers();
    setHidden(false);
  });

  it('plays through the engine when sounds are on', () => {
    const { result } = renderHook(() => useSound());
    expect(result.current.enabled).toBe(true);
    result.current.play('correct');
    expect(mocks.engine.play).toHaveBeenCalledWith('correct', { reduced: false });
  });

  it('passes the reduced-motion preference to the engine', () => {
    mocks.reduced = true;
    const { result } = renderHook(() => useSound());
    result.current.play('badge');
    expect(mocks.engine.play).toHaveBeenCalledWith('badge', { reduced: true });
  });

  it('is silent and disabled when the profile has sounds off or is not loaded', () => {
    mocks.profile = { data: { sounds: false } };
    const off = renderHook(() => useSound());
    expect(off.result.current.enabled).toBe(false);
    off.result.current.play('correct');
    mocks.profile = { data: undefined };
    const loading = renderHook(() => useSound());
    expect(loading.result.current.enabled).toBe(false);
    loading.result.current.play('correct');
    expect(mocks.engine.play).not.toHaveBeenCalled();
  });

  it('is silent while the tab is hidden', () => {
    setHidden(true);
    const { result } = renderHook(() => useSound());
    result.current.play('correct');
    expect(mocks.engine.play).not.toHaveBeenCalled();
  });

  it('is silent while celebrations are held (mock exam in progress)', () => {
    mocks.held = true;
    const { result } = renderHook(() => useSound());
    result.current.play('correct');
    expect(mocks.engine.play).not.toHaveBeenCalled();
  });

  it('lets only one celebration sound through every 1.5 s', () => {
    const { result } = renderHook(() => useSound());
    result.current.play('badge');
    result.current.play('goal');
    expect(mocks.engine.play).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(1400);
    result.current.play('levelUp');
    expect(mocks.engine.play).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(200);
    result.current.play('levelUp');
    expect(mocks.engine.play).toHaveBeenCalledTimes(2);
  });

  it('does not start the window for answer sounds, and answers are never throttled', () => {
    const { result } = renderHook(() => useSound());
    result.current.play('correct');
    result.current.play('wrong');
    result.current.play('badge');
    expect(mocks.engine.play).toHaveBeenCalledTimes(3);
  });

  it('does not start the window when the engine refused to play', () => {
    mocks.engine.play.mockReturnValueOnce(false);
    const { result } = renderHook(() => useSound());
    result.current.play('badge');
    result.current.play('goal');
    expect(mocks.engine.play).toHaveBeenCalledTimes(2);
  });
});
