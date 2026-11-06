import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';
import { ThemeProvider } from '../../app/ThemeProvider.jsx';
import { ToastRegion } from '../../design/ui/Toast.jsx';
import { ApiProvider } from '../api/ApiProvider.jsx';
import { toastStore } from '../toast/store.js';
import { celebrationBus } from './bus.js';
import { CelebrationProvider } from './CelebrationProvider.jsx';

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

function renderProvider() {
  const api = { getProfile: async () => ({ name: 'Ana', theme: 'system', motion: 'reduce', confetti: false, onboardingDone: true }), updateProfile: async () => ({}) };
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
});
