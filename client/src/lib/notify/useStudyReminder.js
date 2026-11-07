import { useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useRef } from 'react';
import { useApi } from '../api/ApiProvider.jsx';
import { useGamification, useProfile } from '../query/hooks.js';
import { qk } from '../query/keys.js';
import { navigate } from '../router/hashLocation.js';
import { dayKey } from '../utils/dates.js';
import { permissionState, showNotification } from './notifications.js';
import { readLastRemindedDay, reminderDue, reminderMessage, remainingXp, writeLastRemindedDay } from './reminder.js';
import { reminderStore } from './store.js';

const CHECK_EVERY_MS = 60_000;

/**
 * Study reminder (MEJORAS R15). While the app is open it checks every 60 s, when the tab becomes visible and
 * whenever the gamification data changes. When `reminderDue` holds it re-reads today's goal first and then:
 * - tab visible: shows the in-app banner;
 * - tab hidden with notification permission: a system notification (click focuses the window, goes Home);
 * - tab hidden without permission: waits; the banner appears when the user comes back.
 * Showing either one writes `learnish.reminder.lastDay`, so it fires once a day. Browsers may delay timers in
 * background tabs by up to a minute; that is acceptable. Mounted by `AppShell`.
 * @param {{ NotificationCtor?: any, intervalMs?: number }} [options]  injectable for tests
 */
export function useStudyReminder({ NotificationCtor, intervalMs = CHECK_EVERY_MS } = {}) {
  const api = useApi();
  const queryClient = useQueryClient();
  const profile = useProfile({ retry: false });
  const gamification = useGamification({ retry: false });
  const latest = useRef({ profile: profile.data, goalMet: gamification.data?.dailyGoal?.met });
  const busy = useRef(false);

  useEffect(() => {
    latest.current = { profile: profile.data, goalMet: gamification.data?.dailyGoal?.met };
  });

  const check = useCallback(async () => {
    if (busy.current) return;
    const { profile: p } = latest.current;
    if (!p?.reminderEnabled) return;
    const evaluate = (goalMet) => {
      const now = new Date();
      return reminderDue({ now, today: dayKey(now), reminderTime: p.reminderTime, enabled: p.reminderEnabled, goalMet: Boolean(goalMet), lastRemindedDay: readLastRemindedDay() });
    };
    if (!evaluate(latest.current.goalMet)) return;
    // Hidden tab without permission: nothing can be shown, so do not poll the server; the visibility handler checks on return.
    if (typeof document !== 'undefined' && document.visibilityState === 'hidden' && permissionState(NotificationCtor) !== 'granted') return;
    busy.current = true;
    try {
      // The goal may have been met on another window or after the last fetch: read it again before nagging.
      let fresh;
      try {
        fresh = await queryClient.fetchQuery({ queryKey: qk.gamification, queryFn: ({ signal }) => api.getGamification({ signal }), staleTime: 0 });
      } catch {
        fresh = queryClient.getQueryData(qk.gamification);
      }
      if (!evaluate(fresh?.dailyGoal?.met)) return;
      const remaining = remainingXp(fresh?.dailyGoal);
      const today = dayKey();
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') {
        const shown = showNotification({
          body: `${reminderMessage(remaining)} ¿Un set de Use of English?`,
          Ctor: NotificationCtor,
          onClick: () => {
            window.focus();
            navigate('/');
          },
        });
        if (shown) writeLastRemindedDay(today);
        return;
      }
      reminderStore.show(remaining);
      writeLastRemindedDay(today);
    } finally {
      busy.current = false;
    }
  }, [api, queryClient, NotificationCtor]);

  useEffect(() => {
    check();
    const timer = setInterval(check, intervalMs);
    const onVisible = () => {
      if (document.visibilityState === 'visible') check();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [check, intervalMs]);

  // Data changes (profile edited, XP earned): re-evaluate, and drop a banner whose goal got met meanwhile.
  const goalMet = gamification.data?.dailyGoal?.met;
  useEffect(() => {
    if (goalMet) reminderStore.dismiss();
    else check();
  }, [goalMet, profile.data?.reminderEnabled, profile.data?.reminderTime, check]);
}
