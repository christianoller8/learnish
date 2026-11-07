import { describe, expect, it, vi } from 'vitest';
import { createDayTicker } from '../../src/scheduler.js';

function fakeTimers() {
  const handles = [];
  return {
    handles,
    setIntervalFn: vi.fn((fn, ms) => {
      const handle = { fn, ms, unref: vi.fn(), cleared: false };
      handles.push(handle);
      return handle;
    }),
    clearIntervalFn: vi.fn((handle) => {
      handle.cleared = true;
    }),
  };
}

const clockAt = (day) => {
  const clock = { day, today: () => clock.day, now: () => 0 };
  return clock;
};

describe('createDayTicker', () => {
  it('ticks every 15 minutes by default, on an unref-ed timer', () => {
    const timers = fakeTimers();
    const ticker = createDayTicker({ clock: clockAt('2026-11-05'), onTick: vi.fn(), ...timers });
    ticker.start();
    expect(timers.setIntervalFn).toHaveBeenCalledTimes(1);
    expect(timers.handles[0].ms).toBe(15 * 60_000);
    expect(timers.handles[0].unref).toHaveBeenCalled();
  });

  it('honours a custom interval', () => {
    const timers = fakeTimers();
    createDayTicker({ clock: clockAt('2026-11-05'), intervalMs: 1000, onTick: vi.fn(), ...timers }).start();
    expect(timers.handles[0].ms).toBe(1000);
  });

  it('does not start two timers', () => {
    const timers = fakeTimers();
    const ticker = createDayTicker({ clock: clockAt('2026-11-05'), onTick: vi.fn(), ...timers });
    ticker.start();
    ticker.start();
    expect(timers.setIntervalFn).toHaveBeenCalledTimes(1);
  });

  it('runs onTick with the current day on every tick (onTick is idempotent per day)', async () => {
    const onTick = vi.fn();
    const clock = clockAt('2026-11-05');
    const ticker = createDayTicker({ clock, onTick, ...fakeTimers() });
    await ticker.tick();
    await ticker.tick();
    clock.day = '2026-11-06';
    await ticker.tick();
    expect(onTick.mock.calls.map(([day]) => day)).toEqual(['2026-11-05', '2026-11-05', '2026-11-06']);
  });

  it('keeps ticking after onTick throws or rejects', async () => {
    const onTick = vi.fn().mockRejectedValueOnce(new Error('disk full')).mockImplementationOnce(() => {
      throw new Error('sync boom');
    });
    const onError = vi.fn();
    const ticker = createDayTicker({ clock: clockAt('2026-11-05'), onTick, onError, ...fakeTimers() });
    await expect(ticker.tick()).resolves.toBeUndefined();
    await expect(ticker.tick()).resolves.toBeUndefined();
    await ticker.tick();
    expect(onTick).toHaveBeenCalledTimes(3);
    expect(onError).toHaveBeenCalledTimes(2);
  });

  it('the timer callback never rejects', async () => {
    const timers = fakeTimers();
    const ticker = createDayTicker({ clock: clockAt('2026-11-05'), onTick: () => Promise.reject(new Error('x')), ...timers });
    ticker.start();
    await expect(Promise.resolve(timers.handles[0].fn())).resolves.toBeUndefined();
  });

  it('stop() clears the timer and is safe to repeat', () => {
    const timers = fakeTimers();
    const ticker = createDayTicker({ clock: clockAt('2026-11-05'), onTick: vi.fn(), ...timers });
    ticker.start();
    ticker.stop();
    ticker.stop();
    expect(timers.handles[0].cleared).toBe(true);
    expect(timers.clearIntervalFn).toHaveBeenCalledTimes(1);
    ticker.start();
    expect(timers.setIntervalFn).toHaveBeenCalledTimes(2);
  });

  it('skips a tick while the previous one is still running', async () => {
    let release;
    const onTick = vi.fn(() => new Promise((resolve) => { release = resolve; setTimeout(resolve, 0); }));
    const ticker = createDayTicker({ clock: clockAt('2026-11-05'), onTick, ...fakeTimers() });
    const first = ticker.tick();
    await ticker.tick();
    expect(onTick).toHaveBeenCalledTimes(1);
    release();
    await first;
    await ticker.tick(); // resolves on its own (see the timer above)
    expect(onTick).toHaveBeenCalledTimes(2);
  });
});
