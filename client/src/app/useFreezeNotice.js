import { useEffect } from 'react';
import { FREEZE_SEEN_KEY, shouldAnnounceFreeze } from '../lib/celebrations/freezeNotice.js';
import { useGamification } from '../lib/query/hooks.js';
import { toast } from '../lib/toast/store.js';
import { addDays, dayKey } from '../lib/utils/dates.js';

const read = () => {
  try {
    return localStorage.getItem(FREEZE_SEEN_KEY);
  } catch {
    return null;
  }
};
const write = (day) => {
  try {
    localStorage.setItem(FREEZE_SEEN_KEY, day);
  } catch {
    /* storage blocked: the notice may repeat after a reload, nothing worse */
  }
};

/**
 * Tells the user once when a streak protector covered a day without study (MEJORAS R11). The last announced
 * day is remembered in localStorage. Mounted by `AppShell` (needs the Api and Query providers).
 */
export function useFreezeNotice() {
  const { data } = useGamification({ retry: false });
  const loaded = Boolean(data);
  const lastUsedDay = data?.streak?.freezes?.lastUsedDay ?? null;

  useEffect(() => {
    if (!loaded || !lastUsedDay) return;
    const today = dayKey();
    const seenDay = read();
    if (shouldAnnounceFreeze({ lastUsedDay, seenDay, today })) {
      toast({
        kind: 'freeze',
        title: lastUsedDay === addDays(today, -1) ? 'Ayer no estudiaste' : 'Un día no estudiaste',
        body: 'Un protector ha salvado tu racha.',
        key: 'freeze-used',
        duration: 6000,
      });
    }
    if (lastUsedDay !== seenDay) write(lastUsedDay);
  }, [loaded, lastUsedDay]);
}
