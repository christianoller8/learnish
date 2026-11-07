import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, render, screen, configure } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ThemeProvider } from '../../app/ThemeProvider.jsx';
import { ToastRegion } from '../../design/ui/Toast.jsx';
import { ApiProvider } from '../api/ApiProvider.jsx';
import { soundEngine } from '../sound/instance.js';
import { resetSoundThrottle } from '../sound/useSound.js';
import { toastStore } from '../toast/store.js';
import { celebrationBus } from './bus.js';
import { CelebrationProvider } from './CelebrationProvider.jsx';

// Findings poll for up to 6 s: jsdom is slow when the machine is busy.
configure({ asyncUtilTimeout: 6000 });

vi.mock('../sound/instance.js', () => ({ soundEngine: { play: vi.fn(() => true), unlock: vi.fn(), close: vi.fn() } }));

const rewards = (overrides = {}) => ({
  xpGained: 0,
  xpTotal: 3500,
  items: [],
  level: { level: 8, title: 'Voz segura', xpIntoLevel: 100, xpForNextLevel: 1000, progress: 0.1, leveledUp: false, previousLevel: 8 },
  badgesUnlocked: [],
  sticker: null,
  streak: { current: 13, longest: 13, extendedToday: false },
  dailyGoal: { goalXp: 50, todayXp: 20, met: false, justMet: false },
  ...overrides,
});

function renderProvider(profile = {}) {
  const api = { getProfile: async () => ({ name: 'Ana', theme: 'system', motion: 'reduce', confetti: false, onboardingDone: true, ...profile }), updateProfile: async () => ({}) };
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <ApiProvider client={api}>
      <QueryClientProvider client={queryClient}>
        <ThemeProvider>
          <CelebrationProvider>
            <ToastRegion />
          </CelebrationProvider>
        </ThemeProvider>
      </QueryClientProvider>
    </ApiProvider>,
  );
}

/** Lets the profile query resolve so the provider knows the sound preference. */
const profileLoaded = () =>
  act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 60));
  });

beforeEach(() => {
  resetSoundThrottle();
  soundEngine.play.mockClear();
});

afterEach(() => {
  toastStore.getSnapshot().forEach((t) => toastStore.dismiss(t.id));
});

describe('CelebrationProvider', () => {
  it('shows a badge toast with the badge name and tier', async () => {
    renderProvider();
    await act(async () => {
      celebrationBus.celebrate(rewards({ badgesUnlocked: [{ id: 'relentless', name: 'Imparable', descriptionEs: '30 días seguidos', icon: 'flame', tier: 'gold', xp: 100 }] }));
    });
    expect(await screen.findByText('Insignia desbloqueada')).toBeInTheDocument();
    expect(screen.getByText(/Imparable: 30 días seguidos\. Oro, \+100 XP\./)).toBeInTheDocument();
  });

  it('plays goal and streak toasts in order', async () => {
    renderProvider();
    await act(async () => {
      celebrationBus.celebrate(rewards({ dailyGoal: { goalXp: 50, todayXp: 55, met: true, justMet: true }, streak: { current: 13, longest: 13, extendedToday: true } }));
    });
    expect(await screen.findByText('Objetivo de hoy cumplido')).toBeInTheDocument();
    expect(await screen.findByText('Racha de 13 días')).toBeInTheDocument();
    expect(screen.getByText('Vuelve mañana para llegar a 14.')).toBeInTheDocument();
  });

  it('announces a sticker and falls back to a toast when its slot is not on screen', async () => {
    renderProvider();
    await act(async () => {
      celebrationBus.celebrate(rewards({ sticker: { number: 2, taskId: 't', pageId: 'rue.p1', pageTitleEs: 'Part 1', component: 'reading', score: 7, maxScore: 8 } }));
    });
    expect(await screen.findByText('Cromo 002 pegado')).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('Cromo 002 pegado en la página de Part 1.');
  });

  it('opens the level-up dialog, skippable, with the title and the next level', async () => {
    renderProvider();
    await act(async () => {
      celebrationBus.celebrate(rewards({ level: { level: 9, title: 'Voz segura', xpIntoLevel: 100, xpForNextLevel: 1000, progress: 0.1, leveledUp: true, previousLevel: 8 } }));
    });
    expect(await screen.findByRole('heading', { name: '¡Nivel 9!', hidden: true })).toBeInTheDocument();
    expect(screen.getByText(/Ya eres «Voz segura»\. Llevas 3500 XP y el nivel 10 está a 900 XP\./)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Seguir', hidden: true }));
    await act(async () => {
      await new Promise((r) => setTimeout(r, 300));
    });
    expect(screen.queryByRole('heading', { name: '¡Nivel 9!', hidden: true })).not.toBeInTheDocument();
  });

  it('shows the weekly challenge toast with its title and XP (R20)', async () => {
    renderProvider();
    await act(async () => {
      celebrationBus.celebrate(rewards({ challengesCompleted: [{ weekStart: '2026-11-02', slot: 1, kind: 'answers', titleEs: 'Responde 60 preguntas', xp: 60 }] }));
    });
    expect(await screen.findByText('Reto semanal superado')).toBeInTheDocument();
    expect(screen.getByText('Responde 60 preguntas. +60 XP.')).toBeInTheDocument();
  });

  it('shows the streak protector toast with the balance (R11)', async () => {
    renderProvider();
    await act(async () => {
      celebrationBus.celebrate(rewards({ streak: { current: 14, longest: 14, extendedToday: false, freezes: 2, freezeEarned: true } }));
    });
    expect(await screen.findByText('Has ganado un protector de racha')).toBeInTheDocument();
    expect(screen.getByText('Tienes 2 de 2.')).toBeInTheDocument();
  });
});

describe('CelebrationProvider sounds (R14)', () => {
  it('stays silent while the profile has sounds off', async () => {
    renderProvider({ sounds: false });
    await profileLoaded();
    await act(async () => {
      celebrationBus.celebrate(rewards({ dailyGoal: { goalXp: 50, todayXp: 55, met: true, justMet: true } }));
    });
    await screen.findByText('Objetivo de hoy cumplido');
    expect(soundEngine.play).not.toHaveBeenCalled();
  });

  it.each([
    ['badge', { badgesUnlocked: [{ id: 'b', name: 'B', descriptionEs: 'd', icon: 'star', tier: 'bronze', xp: 25 }] }, 'badge', 'Insignia desbloqueada'],
    ['challenge', { challengesCompleted: [{ weekStart: '2026-11-02', slot: 1, kind: 'answers', titleEs: 'Responde 60 preguntas', xp: 60 }] }, 'challenge', 'Reto semanal superado'],
    ['goal', { dailyGoal: { goalXp: 50, todayXp: 55, met: true, justMet: true } }, 'goal', 'Objetivo de hoy cumplido'],
    ['streak', { streak: { current: 5, longest: 5, extendedToday: true } }, 'streak', 'Racha de 5 días'],
    ['freeze', { streak: { current: 7, longest: 7, extendedToday: false, freezes: 1, freezeEarned: true } }, 'freeze', 'Has ganado un protector de racha'],
    ['sticker', { sticker: { number: 2, taskId: 't', pageId: 'rue.p1', pageTitleEs: 'Part 1', component: 'reading', score: 7, maxScore: 8 } }, 'sticker', 'Cromo 002 pegado'],
  ])('plays the %s sound with sounds on', async (_name, extra, sound, text) => {
    renderProvider({ sounds: true });
    await profileLoaded();
    await profileLoaded();
    await act(async () => {
      celebrationBus.celebrate(rewards(extra));
    });
    await screen.findByText(text);
    expect(soundEngine.play).toHaveBeenCalledWith(sound, expect.any(Object));
  });

  it('plays levelUp when the level dialog opens, and never for the XP flight', async () => {
    renderProvider({ sounds: true });
    await profileLoaded();
    await act(async () => {
      celebrationBus.celebrate(rewards({ xpGained: 20, level: { level: 9, title: 'Voz segura', xpIntoLevel: 100, xpForNextLevel: 1000, progress: 0.1, leveledUp: true, previousLevel: 8 } }));
    });
    await screen.findByRole('heading', { name: '¡Nivel 9!', hidden: true });
    expect(soundEngine.play.mock.calls.map((c) => c[0])).toEqual(['levelUp']);
  });
});
