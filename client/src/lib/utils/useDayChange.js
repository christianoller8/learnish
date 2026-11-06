import { useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import { qk } from '../query/keys.js';
import { dayKey, msUntilMidnight } from './dates.js';

/**
 * Day-change watcher (ARCHITECTURE §8.15): a timer to local midnight plus `visibilitychange`.
 * When the calendar day changed, it invalidates today's plan, gamification, progress and the review
 * summary so a tab left open overnight shows the new day. Mounted once by `App`.
 */
export function useDayChange() {
  const queryClient = useQueryClient();
  useEffect(() => {
    let current = dayKey();
    let timer = 0;

    const refresh = () => {
      current = dayKey();
      for (const queryKey of [qk.plan.today, qk.gamification, qk.progress.all, qk.review.summary]) {
        queryClient.invalidateQueries({ queryKey });
      }
    };
    const schedule = () => {
      clearTimeout(timer);
      // +1 s so the server is surely on the new day.
      timer = setTimeout(() => {
        refresh();
        schedule();
      }, msUntilMidnight() + 1000);
    };
    const onVisible = () => {
      if (document.visibilityState === 'hidden') return;
      if (dayKey() !== current) refresh();
      schedule();
    };

    schedule();
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [queryClient]);
}
