import { useCallback, useEffect, useSyncExternalStore } from 'react';
import { useUpdateProfile } from '../../features/settings/useUpdateProfile.js';
import { useProfile } from '../../lib/query/hooks.js';
import { startGuidedTour } from '../../lib/tour/launch.js';
import { consumeTourPending, isAutomatedBrowser, markNoveltyShown, noveltyShownThisSession, tourStore } from '../../lib/tour/store.js';
import { toast } from '../../lib/toast/store.js';
import { TourDialog } from './TourDialog.jsx';

/**
 * Mounted once by `AppShell`. It owns three things (MEJORAS R20):
 * - the tour itself, opened with `tourStore.start()` (Settings: "Repetir la visita guiada");
 * - the automatic start right after "Empezar" in /welcome (a session flag, so nothing else ever starts it);
 * - for people who already used the app, a once-per-session toast "Novedades de Learnish 2.1" that offers the tour
 *   ("Ahora no" saves `tourDone`). Automated browsers never get that toast (it would cover what a test clicks).
 * Finishing or skipping saves `tourDone: true`.
 * @param {{ layout: 'default'|'focus'|'bare', isElementVisible?: (element: Element) => boolean }} props
 */
export function TourHost({ layout, isElementVisible }) {
  const open = useSyncExternalStore(tourStore.subscribe, tourStore.isOpen, tourStore.isOpen);
  const profile = useProfile({ retry: false });
  const update = useUpdateProfile({ toast: false });
  const { mutate } = update;

  // "Empezar" in /welcome asked for the tour: start it once the shell is back with its navigation.
  useEffect(() => {
    if (layout === 'bare') return;
    if (consumeTourPending()) startGuidedTour();
  }, [layout]);

  const ready = Boolean(profile.data);
  const showNovelty = ready && profile.data.onboardingDone && !profile.data.tourDone;
  useEffect(() => {
    if (!showNovelty || layout === 'bare' || noveltyShownThisSession() || isAutomatedBrowser()) return;
    markNoveltyShown();
    toast({
      kind: 'info',
      title: 'Novedades de Learnish 2.1',
      body: 'Haz la visita guiada.',
      key: 'tour-novelty',
      duration: 12_000,
      action: { label: 'Ver', onClick: startGuidedTour },
      secondaryAction: { label: 'Ahora no', onClick: () => mutate({ tourDone: true }) },
    });
  }, [showNovelty, layout, mutate]);

  const close = useCallback(
    (completed) => {
      tourStore.stop();
      if (completed && !profile.data?.tourDone) mutate({ tourDone: true });
    },
    [mutate, profile.data?.tourDone],
  );

  return open ? <TourDialog onClose={close} isElementVisible={isElementVisible} /> : null;
}
