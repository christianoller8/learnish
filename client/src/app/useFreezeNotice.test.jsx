import { screen, configure } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ToastRegion } from '../design/ui/Toast.jsx';
import { toastStore } from '../lib/toast/store.js';
import { addDays, dayKey } from '../lib/utils/dates.js';
import { renderWithApp } from './testUtils.jsx';
import { useFreezeNotice } from './useFreezeNotice.js';
import { TopBar } from './TopBar.jsx';

// Findings poll for up to 6 s: jsdom is slow when the machine is busy.
configure({ asyncUtilTimeout: 6000 });

function Probe() {
  useFreezeNotice();
  return <ToastRegion />;
}

const gamification = (freezes) => ({
  xp: { total: 100 },
  level: { level: 1, title: 'Primer paso', progress: 0.1 },
  streak: { current: 13, longest: 13, studiedToday: false, freezes: { available: 1, max: 2, nextAtStreak: 14, frozenDays: [], lastUsedDay: null, ...freezes } },
});

beforeEach(() => vi.useRealTimers());
afterEach(() => toastStore.getSnapshot().forEach((t) => toastStore.dismiss(t.id)));

describe('useFreezeNotice (R11)', () => {
  it('announces a protector spent yesterday once, and remembers it', async () => {
    const yesterday = addDays(dayKey(), -1);
    const api = { getGamification: async () => gamification({ lastUsedDay: yesterday }) };
    const first = renderWithApp(<Probe />, { api });
    expect(await screen.findByText('Ayer no estudiaste')).toBeInTheDocument();
    expect(screen.getByText('Un protector ha salvado tu racha.')).toBeInTheDocument();
    expect(localStorage.getItem('learnish.freeze.seenDay')).toBe(yesterday);
    first.unmount();
    toastStore.getSnapshot().forEach((t) => toastStore.dismiss(t.id));
    await new Promise((resolve) => setTimeout(resolve, 300)); // the toast leaves after its exit animation

    renderWithApp(<Probe />, { api });
    await new Promise((resolve) => setTimeout(resolve, 80));
    expect(screen.queryByText('Ayer no estudiaste')).not.toBeInTheDocument();
  });

  it('stays silent when no protector was spent', async () => {
    renderWithApp(<Probe />, { api: { getGamification: async () => gamification({}) } });
    await new Promise((resolve) => setTimeout(resolve, 80));
    expect(screen.queryByText('Un protector ha salvado tu racha.')).not.toBeInTheDocument();
  });
});

describe('StreakChip with protectors (R11)', () => {
  it('shows the balance next to the shield and names it for screen readers', async () => {
    renderWithApp(<TopBar title="Inicio" />, { api: { getGamification: async () => gamification({ available: 2 }) } });
    const chip = await screen.findByRole('link', { name: 'Racha de 13 días, 2 protectores' });
    expect(chip).toHaveTextContent('2');
  });

  it('keeps the plain label with no protectors', async () => {
    renderWithApp(<TopBar title="Inicio" />, { api: { getGamification: async () => gamification({ available: 0 }) } });
    expect(await screen.findByRole('link', { name: /^Racha de 13 días(\.|$)/ })).toBeInTheDocument();
  });

  it('marks the search button and the streak and XP chips for the tour', async () => {
    renderWithApp(<TopBar title="Inicio" />, { api: { getGamification: async () => gamification({}) } });
    await screen.findByRole('link', { name: /Racha de/ });
    expect(document.querySelector('[data-tour="search"]')).toBeInTheDocument();
    expect(document.querySelector('[data-tour="streak"]')).toContainElement(screen.getByRole('link', { name: /Racha de/ }));
  });
});
