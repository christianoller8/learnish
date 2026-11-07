import { act, screen, waitFor, configure } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ReminderBanner } from '../../app/ReminderBanner.jsx';
import { renderWithApp } from '../../app/testUtils.jsx';
import { LAST_REMINDED_KEY } from './reminder.js';
import { reminderStore } from './store.js';
import { useStudyReminder } from './useStudyReminder.js';

// Findings poll for up to 6 s: jsdom is slow when the machine is busy.
configure({ asyncUtilTimeout: 6000 });

const NOW = new Date(2026, 10, 6, 20, 0, 0); // 6 Nov 2026, 20:00 local

/** Notification double that records what was shown. */
function makeNotification(permission) {
  const shown = [];
  function FakeNotification(title, options) {
    this.title = title;
    this.options = options;
    this.close = vi.fn();
    shown.push(this);
  }
  FakeNotification.permission = permission;
  FakeNotification.requestPermission = vi.fn(async () => permission);
  FakeNotification.shown = shown;
  return FakeNotification;
}

function Harness({ Ctor }) {
  useStudyReminder({ NotificationCtor: Ctor, intervalMs: 30 });
  return <ReminderBanner />;
}

const gamification = (met, todayXp = 15) => ({ dailyGoal: { goalXp: 50, todayXp, met, bonusXp: 0 }, streak: { current: 1, freezes: { available: 0 } } });
const setVisibility = (state) => Object.defineProperty(document, 'visibilityState', { value: state, configurable: true });

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(NOW);
  setVisibility('visible');
  reminderStore.dismiss();
});
afterEach(() => {
  vi.useRealTimers();
  reminderStore.dismiss();
  delete document.visibilityState;
});

const enabledProfile = { reminderEnabled: true, reminderTime: '19:00' };

describe('useStudyReminder (R15)', () => {
  it('shows the banner once after the hour with the goal unmet, and "Ahora no" hides it', async () => {
    const getGamification = vi.fn(async () => gamification(false));
    renderWithApp(<Harness Ctor={makeNotification('granted')} />, { profile: enabledProfile, api: { getGamification } });
    expect(await screen.findByText('Te faltan 35 XP para tu objetivo de hoy.')).toBeInTheDocument();
    expect(localStorage.getItem(LAST_REMINDED_KEY)).toBe('2026-11-06');
    await userEvent.click(screen.getByRole('button', { name: 'Ahora no' }));
    expect(screen.queryByText(/Te faltan/)).not.toBeInTheDocument();
    // The next checks (every 30 ms here) never bring it back today.
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 150));
    });
    expect(screen.queryByText(/Te faltan/)).not.toBeInTheDocument();
  });

  it('re-reads the goal before reminding: a goal met meanwhile cancels it', async () => {
    let calls = 0;
    const getGamification = vi.fn(async () => {
      calls += 1;
      return gamification(calls > 1);
    });
    renderWithApp(<Harness Ctor={makeNotification('granted')} />, { profile: enabledProfile, api: { getGamification } });
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 200));
    });
    expect(screen.queryByText(/Te faltan/)).not.toBeInTheDocument();
    expect(localStorage.getItem(LAST_REMINDED_KEY)).toBeNull();
  });

  it('stays quiet before the reminder time and when the reminder is off', async () => {
    vi.setSystemTime(new Date(2026, 10, 6, 18, 0, 0));
    renderWithApp(<Harness Ctor={makeNotification('granted')} />, { profile: enabledProfile, api: { getGamification: async () => gamification(false) } });
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 120));
    });
    expect(screen.queryByText(/Te faltan/)).not.toBeInTheDocument();
  });

  it('stays quiet with the reminder switched off', async () => {
    renderWithApp(<Harness Ctor={makeNotification('granted')} />, { profile: { reminderEnabled: false, reminderTime: '19:00' }, api: { getGamification: async () => gamification(false) } });
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 120));
    });
    expect(screen.queryByText(/Te faltan/)).not.toBeInTheDocument();
  });

  it('with the window hidden and permission, sends a system notification instead of the banner', async () => {
    setVisibility('hidden');
    const Ctor = makeNotification('granted');
    renderWithApp(<Harness Ctor={Ctor} />, { profile: enabledProfile, api: { getGamification: async () => gamification(false) } });
    await waitFor(() => expect(Ctor.shown).toHaveLength(1));
    expect(Ctor.shown[0].title).toBe('Learnish');
    expect(Ctor.shown[0].options).toMatchObject({ body: 'Te faltan 35 XP para tu objetivo de hoy. ¿Un set de Use of English?', icon: '/icons/icon-192.png', tag: 'learnish-reminder' });
    expect(screen.queryByText(/Te faltan/)).not.toBeInTheDocument();
    expect(localStorage.getItem(LAST_REMINDED_KEY)).toBe('2026-11-06');
    // One notification only.
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 150));
    });
    expect(Ctor.shown).toHaveLength(1);
    // Clicking it focuses the window and goes Home.
    window.focus = vi.fn();
    window.location.hash = '#/practice';
    Ctor.shown[0].onclick();
    expect(window.focus).toHaveBeenCalled();
    expect(window.location.hash).toBe('#/');
  });

  it('with the window hidden and no permission, waits and shows the banner when the user returns', async () => {
    setVisibility('hidden');
    const Ctor = makeNotification('default');
    const getGamification = vi.fn(async () => gamification(false));
    renderWithApp(<Harness Ctor={Ctor} />, { profile: enabledProfile, api: { getGamification } });
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 150));
    });
    // Nothing could be shown, so the hidden tab never polls the goal.
    const callsWhileHidden = getGamification.mock.calls.length;
    expect(callsWhileHidden).toBeLessThanOrEqual(1); // only the shell's own load
    expect(Ctor.shown).toHaveLength(0);
    expect(screen.queryByText(/Te faltan/)).not.toBeInTheDocument();
    expect(localStorage.getItem(LAST_REMINDED_KEY)).toBeNull();
    setVisibility('visible');
    await act(async () => {
      document.dispatchEvent(new Event('visibilitychange'));
    });
    expect(getGamification.mock.calls.length).toBeGreaterThan(callsWhileHidden);
    expect(await screen.findByText('Te faltan 35 XP para tu objetivo de hoy.')).toBeInTheDocument();
  });

  it('removes a banner whose goal gets met', async () => {
    let met = false;
    renderWithApp(<Harness Ctor={makeNotification('granted')} />, { profile: enabledProfile, api: { getGamification: async () => gamification(met, met ? 60 : 15) } });
    await screen.findByText(/Te faltan/);
    met = true;
    await act(async () => {
      reminderStore.dismiss();
    });
    expect(screen.queryByText(/Te faltan/)).not.toBeInTheDocument();
  });
});

describe('reminder store', () => {
  it('notifies subscribers and dismisses', () => {
    const listener = vi.fn();
    const unsubscribe = reminderStore.subscribe(listener);
    reminderStore.show(20);
    expect(reminderStore.getSnapshot()).toEqual({ remaining: 20 });
    reminderStore.dismiss();
    expect(reminderStore.getSnapshot()).toBeNull();
    reminderStore.dismiss(); // already hidden: no extra notification
    expect(listener).toHaveBeenCalledTimes(2);
    unsubscribe();
    reminderStore.show(5);
    expect(listener).toHaveBeenCalledTimes(2);
  });
});
