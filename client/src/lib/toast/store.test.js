import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createToastStore } from './store.js';

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe('toast store', () => {
  it('pushes a toast and removes it after the visible time plus the leave transition', () => {
    const store = createToastStore();
    const id = store.push({ kind: 'success', title: 'Guardado' });
    expect(store.getSnapshot()).toHaveLength(1);
    expect(store.getSnapshot()[0]).toMatchObject({ id, kind: 'success', title: 'Guardado', leaving: false });
    vi.advanceTimersByTime(4200);
    expect(store.getSnapshot()[0].leaving).toBe(true);
    vi.advanceTimersByTime(160);
    expect(store.getSnapshot()).toHaveLength(0);
  });

  it('pausing stops the countdown and resuming restarts it with the remaining time', () => {
    const store = createToastStore();
    const id = store.push({ title: 'x' });
    vi.advanceTimersByTime(3000);
    store.pause(id);
    vi.advanceTimersByTime(10_000);
    expect(store.getSnapshot()[0].leaving).toBe(false);
    store.resume(id);
    vi.advanceTimersByTime(1100);
    expect(store.getSnapshot()[0]?.leaving).toBe(false);
    vi.advanceTimersByTime(200);
    expect(store.getSnapshot()[0].leaving).toBe(true);
  });

  it('sticky toasts (duration null) stay until dismissed', () => {
    const store = createToastStore();
    const id = store.push({ title: 'Error', kind: 'error', duration: null });
    vi.advanceTimersByTime(60_000);
    expect(store.getSnapshot()).toHaveLength(1);
    store.dismiss(id);
    vi.advanceTimersByTime(200);
    expect(store.getSnapshot()).toHaveLength(0);
  });

  it('keeps at most four toasts, dismissing the oldest', () => {
    const store = createToastStore();
    for (let i = 0; i < 6; i += 1) store.push({ title: `t${i}`, duration: null });
    vi.advanceTimersByTime(200);
    const titles = store.getSnapshot().map((t) => t.title);
    expect(titles).toEqual(['t2', 't3', 't4', 't5']);
  });

  it('notifies subscribers and stops after unsubscribe', () => {
    const store = createToastStore();
    const listener = vi.fn();
    const off = store.subscribe(listener);
    store.push({ title: 'a' });
    expect(listener).toHaveBeenCalled();
    listener.mockClear();
    off();
    store.push({ title: 'b' });
    expect(listener).not.toHaveBeenCalled();
  });

  it('replaces a toast that reuses the same key instead of stacking duplicates', () => {
    const store = createToastStore();
    store.push({ title: 'v1', key: 'saved' });
    store.push({ title: 'v2', key: 'saved' });
    expect(store.getSnapshot()).toHaveLength(1);
    expect(store.getSnapshot()[0].title).toBe('v2');
  });

  it('dismissing an unknown id is harmless', () => {
    const store = createToastStore();
    expect(() => store.dismiss(999)).not.toThrow();
    expect(() => store.pause(999)).not.toThrow();
    expect(() => store.resume(999)).not.toThrow();
  });
});
