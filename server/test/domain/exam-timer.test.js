import { describe, expect, it } from 'vitest';
import { createTimer, heartbeat, isExpired, isRunning, pause, remainingMs, resume, settleOnLoad, start } from '../../src/domain/exam-timer.js';

const MIN = 60_000;
const T0 = 1_000_000;

describe('exam timer', () => {
  it('starts stopped with the full time', () => {
    expect(createTimer(75 * MIN)).toEqual({ remainingMs: 75 * MIN, endsAt: null, lastTickAt: null });
  });

  it('start and resume set the end and the last tick', () => {
    const timer = start(createTimer(10 * MIN), T0);
    expect(timer).toEqual({ remainingMs: 10 * MIN, endsAt: T0 + 10 * MIN, lastTickAt: T0 });
    expect(resume(createTimer(MIN), T0)).toEqual({ remainingMs: MIN, endsAt: T0 + MIN, lastTickAt: T0 });
    expect(isRunning(timer)).toBe(true);
    expect(isRunning(createTimer(MIN))).toBe(false);
  });

  it('heartbeat updates the remaining time of a running timer', () => {
    const timer = heartbeat(start(createTimer(10 * MIN), T0), T0 + 5000);
    expect(timer).toEqual({ remainingMs: 10 * MIN - 5000, endsAt: T0 + 10 * MIN, lastTickAt: T0 + 5000 });
  });

  it('heartbeat does nothing when paused and never goes below zero', () => {
    const paused = createTimer(MIN);
    expect(heartbeat(paused, T0)).toEqual(paused);
    expect(heartbeat(start(createTimer(MIN), T0), T0 + 5 * MIN).remainingMs).toBe(0);
  });

  it('pause freezes the remaining time', () => {
    const paused = pause(start(createTimer(10 * MIN), T0), T0 + 3 * MIN);
    expect(paused).toEqual({ remainingMs: 7 * MIN, endsAt: null, lastTickAt: T0 });
    expect(pause(createTimer(MIN), T0)).toEqual(createTimer(MIN));
    expect(pause(start(createTimer(MIN), T0), T0 + 9 * MIN).remainingMs).toBe(0);
  });

  it('a reload settles the timer in pause using the last heartbeat (gift <= 5 s)', () => {
    let timer = start(createTimer(10 * MIN), T0);
    timer = heartbeat(timer, T0 + 60_000);
    const settled = settleOnLoad(timer);
    expect(settled).toEqual({ remainingMs: 9 * MIN, endsAt: null, lastTickAt: T0 + 60_000 });
    const lost = timer.endsAt - timer.lastTickAt - settled.remainingMs;
    expect(lost).toBe(0);
  });

  it('settleOnLoad leaves a paused timer alone and never goes below zero', () => {
    const paused = createTimer(MIN);
    expect(settleOnLoad(paused)).toEqual(paused);
    expect(settleOnLoad({ remainingMs: 5, endsAt: T0, lastTickAt: T0 + 10 }).remainingMs).toBe(0);
  });

  it('sleeping for hours does not charge more than the last heartbeat', () => {
    const timer = heartbeat(start(createTimer(75 * MIN), T0), T0 + 10_000);
    expect(settleOnLoad(timer).remainingMs).toBe(75 * MIN - 10_000);
  });

  it('is expired when running past the end or with nothing left', () => {
    const running = start(createTimer(MIN), T0);
    expect(isExpired(running, T0 + MIN - 1)).toBe(false);
    expect(isExpired(running, T0 + MIN)).toBe(true);
    expect(isExpired({ remainingMs: 0, endsAt: null, lastTickAt: null }, T0)).toBe(true);
    expect(isExpired(createTimer(MIN), T0 + 99 * MIN)).toBe(false);
  });

  it('reports the time left', () => {
    const running = start(createTimer(MIN), T0);
    expect(remainingMs(running, T0 + 20_000)).toBe(40_000);
    expect(remainingMs(running, T0 + 2 * MIN)).toBe(0);
    expect(remainingMs(createTimer(MIN), T0)).toBe(MIN);
  });
});
