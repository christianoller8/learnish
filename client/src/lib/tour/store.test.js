import { beforeEach, describe, expect, it, vi } from 'vitest';
import { consumeTourPending, createTourStore, isAutomatedBrowser, markNoveltyShown, markTourPending, noveltyShownThisSession } from './store.js';

beforeEach(() => sessionStorage.clear());

describe('tour store', () => {
  it('opens and closes, notifying subscribers once per change', () => {
    const store = createTourStore();
    const listener = vi.fn();
    store.subscribe(listener);
    expect(store.isOpen()).toBe(false);
    store.start();
    store.start(); // already open: nothing new
    expect(store.isOpen()).toBe(true);
    store.stop();
    store.stop();
    expect(store.isOpen()).toBe(false);
    expect(listener).toHaveBeenCalledTimes(2);
  });

  it('stops notifying after unsubscribe', () => {
    const store = createTourStore();
    const listener = vi.fn();
    const off = store.subscribe(listener);
    off();
    store.start();
    expect(listener).not.toHaveBeenCalled();
  });
});

describe('session flags', () => {
  it('the pending tour is consumed exactly once', () => {
    expect(consumeTourPending()).toBe(false);
    markTourPending();
    expect(consumeTourPending()).toBe(true);
    expect(consumeTourPending()).toBe(false);
  });

  it('remembers that the novelty toast was shown this session', () => {
    expect(noveltyShownThisSession()).toBe(false);
    markNoveltyShown();
    expect(noveltyShownThisSession()).toBe(true);
  });

  it('survives blocked session storage', () => {
    const spy = vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    expect(consumeTourPending()).toBe(false);
    expect(noveltyShownThisSession()).toBe(false);
    spy.mockRestore();
  });
});

describe('isAutomatedBrowser', () => {
  it('follows navigator.webdriver (Playwright, WebDriver)', () => {
    expect(isAutomatedBrowser({ webdriver: true })).toBe(true);
    expect(isAutomatedBrowser({ webdriver: false })).toBe(false);
    expect(isAutomatedBrowser({})).toBe(false);
    expect(isAutomatedBrowser(undefined)).toBe(false);
  });
});
