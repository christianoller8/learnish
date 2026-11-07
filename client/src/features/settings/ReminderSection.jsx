import { useEffect, useState } from 'react';
import { Button } from '../../design/ui/Button.jsx';
import { TextField, Switch } from '../../design/ui/Field.jsx';
import { permissionState, requestNotificationPermission, showNotification } from '../../lib/notify/notifications.js';
import { permissionLabel, remainingXp } from '../../lib/notify/reminder.js';
import { reminderStore } from '../../lib/notify/store.js';
import { useGamification } from '../../lib/query/hooks.js';
import { Section } from './SettingsSections.jsx';
import { useUpdateProfile } from './useUpdateProfile.js';
import styles from './SettingsPage.module.css';

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

/** Study reminder (R15): switch, time and notification permission state, with a "Probar" button. */
export function ReminderSection({ profile }) {
  const update = useUpdateProfile();
  const gamification = useGamification({ retry: false });
  const [permission, setPermission] = useState(() => permissionState());
  // While the user edits, the draft is shown; otherwise the saved time.
  const [draft, setDraft] = useState(null);
  const time = draft ?? profile.reminderTime ?? '19:00';

  // The user may change the permission in the address bar lock: look again when the tab comes back.
  useEffect(() => {
    const refresh = () => setPermission(permissionState());
    window.addEventListener('focus', refresh);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      window.removeEventListener('focus', refresh);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, []);

  const toggle = (checked) => {
    // The permission prompt must start inside this click, before anything asynchronous.
    if (checked && permissionState() === 'default') requestNotificationPermission().then(setPermission);
    update.mutate({ reminderEnabled: checked });
  };

  const changeTime = (value) => {
    setDraft(value);
    if (TIME.test(value) && value !== profile.reminderTime) update.mutate({ reminderTime: value });
  };

  const test = () => {
    const remaining = remainingXp(gamification.data?.dailyGoal) || profile.dailyGoalXp;
    const shown = showNotification({ body: `Esta es una prueba: te faltan ${remaining} XP para tu objetivo de hoy.`, onClick: () => window.focus() });
    if (!shown) reminderStore.show(remaining);
  };

  return (
    <Section id="settings-reminder" title="Recordatorio de estudio" lead="Un aviso a la hora que elijas si aún no has cumplido el objetivo de hoy. Funciona mientras Learnish está abierto.">
      <div className={styles.switchRow}>
        <div>
          <span className={styles.label}>Recordarme estudiar</span>
          <p className={styles.hint} aria-live="polite">
            {permissionLabel(permission)}
          </p>
        </div>
        <Switch label="Recordatorio de estudio" checked={Boolean(profile.reminderEnabled)} onChange={toggle} disabled={update.isPending} />
      </div>
      <div className={styles.timeRow}>
        <TextField
          label="Hora del aviso"
          type="time"
          step={60}
          value={time}
          onChange={(event) => changeTime(event.target.value)}
          onBlur={() => setDraft(null)}
          disabled={!profile.reminderEnabled}
          fieldClassName={styles.timeField}
        />
        <Button variant="secondary" icon="bell" onClick={test}>
          Probar aviso
        </Button>
      </div>
    </Section>
  );
}
