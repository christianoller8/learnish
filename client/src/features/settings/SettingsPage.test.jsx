import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { baseProfile, mockMedia, renderWithApp } from '../../app/testUtils.jsx';
import { ToastRegion } from '../../design/ui/Toast.jsx';
import SettingsPage from './SettingsPage.jsx';

// The Settings page is long and jsdom is slow on the first render.
vi.setConfig({ testTimeout: 20_000 });

const aiSettings = {
  configured: false,
  maskedKey: null,
  updatedAt: null,
  lastTestedAt: null,
  lastTestOk: null,
  model: 'claude-opus-5-5',
  consent: false,
  dailyLimit: 20,
  usedToday: 0,
  costEstimateUsd: '0,07',
  features: [],
  keyStorage: null,
  keyReadable: null,
  spentTodayUsd: '0,00',
};
const health = { status: 'ok', version: '2.1.0', sqliteDriver: 'node:sqlite', lastBackupDay: null, aiFake: false, content: { ok: true, errorCount: 0, counts: { tasks: 1, questions: 2, theory: 3 } } };

/** Renders the Settings page with a double API and returns the spies. */
export function renderSettings({ profile = {}, api = {} } = {}) {
  const updateProfile = vi.fn(async (patch) => ({ ...baseProfile, ...profile, ...patch }));
  const result = renderWithApp(
    <>
      <SettingsPage />
      <ToastRegion />
    </>,
    {
      profile,
      api: {
        updateProfile,
        getAiSettings: async () => aiSettings,
        getHealth: async () => health,
        getLegacyStatus: async () => ({ status: 'none' }),
        ...api,
      },
    },
  );
  return { ...result, updateProfile };
}

afterEach(() => {
  for (const attr of ['data-reading-size', 'data-contrast']) document.documentElement.removeAttribute(attr);
  mockMedia([]);
});

vi.mock('../../lib/sound/instance.js', () => ({ soundEngine: { play: vi.fn(() => true), unlock: vi.fn(), close: vi.fn() } }));

describe('Settings > Sonidos (R14)', () => {
  it('starts off, saves the switch and tests the sound even while it is off', async () => {
    const { soundEngine } = await import('../../lib/sound/instance.js');
    const { updateProfile } = renderSettings();
    const toggle = await screen.findByRole('switch', { name: 'Sonidos' });
    expect(toggle).toHaveAttribute('aria-checked', 'false');
    await userEvent.click(screen.getByRole('button', { name: 'Probar' }));
    expect(soundEngine.unlock).toHaveBeenCalled();
    expect(soundEngine.play).toHaveBeenCalledWith('correct', expect.any(Object));
    await userEvent.click(toggle);
    expect(updateProfile).toHaveBeenCalledWith({ sounds: true });
  });
});

describe('Settings > Apariencia (R3, R5)', () => {
  it('saves the English reading size, applies it and mirrors it to localStorage', async () => {
    const { updateProfile } = renderSettings();
    const group = await screen.findByRole('radiogroup', { name: 'Tamaño del texto en inglés' });
    await userEvent.click(within(group).getByRole('radio', { name: 'Muy grande' }));
    expect(updateProfile).toHaveBeenCalledWith({ readingSize: 'xl' });
    await waitFor(() => expect(document.documentElement.getAttribute('data-reading-size')).toBe('xl'));
    expect(localStorage.getItem('learnish.readingSize')).toBe('xl');
    await userEvent.click(within(group).getByRole('radio', { name: 'Normal' }));
    await waitFor(() => expect(document.documentElement.hasAttribute('data-reading-size')).toBe(false));
  });

  it('shows the Literata sample sentence in English', async () => {
    renderSettings();
    const sample = await screen.findByText('The quick decision to travel by train surprised everyone.');
    expect(sample).toHaveAttribute('lang', 'en');
  });

  it('starts from the profile reading size', async () => {
    renderSettings({ profile: { readingSize: 'l' } });
    const group = await screen.findByRole('radiogroup', { name: 'Tamaño del texto en inglés' });
    await waitFor(() => expect(within(group).getByRole('radio', { name: 'Grande' })).toBeChecked());
    expect(document.documentElement.getAttribute('data-reading-size')).toBe('l');
  });

  it('forces high contrast and persists it', async () => {
    const { updateProfile } = renderSettings();
    const toggle = await screen.findByRole('switch', { name: 'Contraste alto' });
    expect(toggle).toHaveAttribute('aria-checked', 'false');
    await userEvent.click(toggle);
    expect(updateProfile).toHaveBeenCalledWith({ contrast: 'more' });
    await waitFor(() => expect(document.documentElement.getAttribute('data-contrast')).toBe('more'));
    expect(localStorage.getItem('learnish.contrast')).toBe('more');
    await userEvent.click(screen.getByRole('switch', { name: 'Contraste alto' }));
    await waitFor(() => expect(document.documentElement.hasAttribute('data-contrast')).toBe(false));
  });
});
