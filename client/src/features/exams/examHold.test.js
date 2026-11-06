import { afterEach, describe, expect, it } from 'vitest';
import { celebrationBus } from '../../lib/celebrations/bus.js';
import { holdForExam, releaseForExam } from './examHold.js';

afterEach(() => {
  releaseForExam(1);
  releaseForExam(2);
});

describe('examHold', () => {
  it('holds once per session and releases once, however many times it is called', () => {
    holdForExam(1);
    holdForExam(1);
    expect(celebrationBus.isHeld()).toBe(true);
    releaseForExam(1);
    expect(celebrationBus.isHeld()).toBe(false);
    releaseForExam(1);
    expect(celebrationBus.isHeld()).toBe(false);
  });

  it('keeps sessions independent', () => {
    holdForExam(1);
    holdForExam(2);
    releaseForExam(1);
    expect(celebrationBus.isHeld()).toBe(true);
    releaseForExam(2);
    expect(celebrationBus.isHeld()).toBe(false);
  });
});
