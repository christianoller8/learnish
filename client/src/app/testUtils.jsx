import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render } from '@testing-library/react';
import { memoryLocation } from 'wouter/memory-location';
import { Router } from 'wouter';
import { ApiProvider } from '../lib/api/ApiProvider.jsx';
import { ThemeProvider } from './ThemeProvider.jsx';

/** Profile with every v2.1 field at its neutral value, for component tests. */
export const baseProfile = {
  name: 'Ana',
  examDate: null,
  dailyGoalXp: 50,
  theme: 'system',
  motion: 'system',
  confetti: true,
  onboardingDone: true,
  aiConsent: false,
  readingSize: 'm',
  contrast: 'system',
  sounds: false,
  reminderEnabled: false,
  reminderTime: '19:00',
  speechConsent: false,
  tourDone: true,
  targetScale: 160,
  weeklySeenWeek: null,
};

/** Sets what `window.matchMedia` answers for the given queries (everything else does not match). */
export function mockMedia(matching = []) {
  window.matchMedia = (query) => ({
    matches: matching.some((m) => query.includes(m)),
    media: query,
    onchange: null,
    addEventListener() {},
    removeEventListener() {},
    addListener() {},
    removeListener() {},
    dispatchEvent: () => false,
  });
}

/**
 * Renders `ui` inside Api, Query, Theme and a memory router with a double API client.
 * `api` is merged over a default that serves `baseProfile`.
 */
export function renderWithApp(ui, { api = {}, path = '/', profile = {} } = {}) {
  const client = {
    getProfile: async () => ({ ...baseProfile, ...profile }),
    updateProfile: async (patch) => ({ ...baseProfile, ...profile, ...patch }),
    getGamification: async () => null,
    ...api,
  };
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  const { hook } = memoryLocation({ path });
  const result = render(
    <ApiProvider client={client}>
      <QueryClientProvider client={queryClient}>
        <ThemeProvider>
          <Router hook={hook}>{ui}</Router>
        </ThemeProvider>
      </QueryClientProvider>
    </ApiProvider>,
  );
  return { ...result, api: client, queryClient };
}
