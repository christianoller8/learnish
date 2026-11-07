import { useSyncExternalStore } from 'react';
import { Button } from '../design/ui/Button.jsx';
import { Banner } from '../design/ui/Feedback.jsx';
import { reminderMessage } from '../lib/notify/reminder.js';
import { reminderStore } from '../lib/notify/store.js';
import { navigate } from '../lib/router/hashLocation.js';
import styles from './ReminderBanner.module.css';

/**
 * In-app study reminder (MEJORAS R15), at the top of the content. "Ahora no" hides it until tomorrow (the day
 * was already stored when it appeared); "Empezar el plan" opens today's plan.
 */
export function ReminderBanner() {
  const banner = useSyncExternalStore(reminderStore.subscribe, reminderStore.getSnapshot, reminderStore.getSnapshot);
  if (!banner) return null;
  return (
    <div className={styles.wrap}>
      <Banner
        kind="info"
        title="Hora de estudiar"
        action={
          <>
            <Button
              size="sm"
              variant="primary"
              onClick={() => {
                reminderStore.dismiss();
                navigate('/plan');
              }}
            >
              Empezar el plan
            </Button>
            <Button size="sm" variant="ghost" onClick={() => reminderStore.dismiss()}>
              Ahora no
            </Button>
          </>
        }
      >
        {reminderMessage(banner.remaining)}
      </Banner>
    </div>
  );
}
