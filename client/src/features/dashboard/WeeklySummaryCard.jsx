import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Icon } from '../../design/icons/Icon.jsx';
import { Button } from '../../design/ui/Button.jsx';
import { Card } from '../../design/ui/Card.jsx';
import { useApi } from '../../lib/api/ApiProvider.jsx';
import { errorMessage } from '../../lib/api/errors.js';
import { useProfile } from '../../lib/query/hooks.js';
import { qk } from '../../lib/query/keys.js';
import { cx } from '../../lib/utils/cx.js';
import { formatNumber } from '../../lib/utils/format.js';
import { useWeeklySummary } from '../progress/queries.js';
import { shouldShowWeekly, weeklyView } from './weekly.js';
import styles from './WeeklySummaryCard.module.css';

const DELTA_ICON = { up: 'trend-up', down: 'trend-down', flat: null };

function Delta({ delta, label }) {
  if (!delta) return null;
  const icon = DELTA_ICON[delta.kind];
  return (
    <span className={cx(styles.delta, styles[`delta_${delta.kind}`])}>
      {icon ? <Icon name={icon} size={14} /> : null}
      {delta.text}
      <span className="sr-only"> {label}</span>
    </span>
  );
}

/**
 * Summary of the week that just ended, shown once on Inicio (MEJORAS R11). "Entendido" saves the week's
 * Monday in the profile so it does not come back. Renders nothing while loading, on error, for an empty week
 * or once it was acknowledged: it is a bonus, never a blocker.
 */
export function WeeklySummaryCard() {
  const api = useApi();
  const queryClient = useQueryClient();
  const profile = useProfile();
  const query = useWeeklySummary();
  const dismiss = useMutation({
    mutationFn: (week) => api.updateProfile({ weeklySeenWeek: week }),
    onSuccess: (next) => queryClient.setQueryData(qk.profile, next),
  });

  const summary = query.data;
  if (!profile.data || !shouldShowWeekly(summary, profile.data.weeklySeenWeek)) return null;
  const view = weeklyView(summary);

  return (
    <Card as="section" aria-labelledby="weekly-title" variant="outline" className={styles.card}>
      <div className={styles.top}>
        <span className={styles.stamp} aria-hidden="true">
          <Icon name="calendar" size={20} />
        </span>
        <div className={styles.titles}>
          <h2 className="t-h4" id="weekly-title">
            Tu semana pasada
          </h2>
          <p className={styles.headline}>{summary.headlineEs}</p>
        </div>
      </div>

      <div className={styles.numbers}>
        <p className={styles.big}>
          <b className="t-num-xl">{formatNumber(summary.xp)}</b>
          <span>XP</span>
          <Delta delta={view.xpDelta} label="respecto a la semana anterior" />
        </p>
        <p className={styles.big}>
          <b className="t-num-xl">{view.accuracyText}</b>
          <span>de acierto en primer intento</span>
          <Delta delta={view.accuracyDelta} label="respecto a la semana anterior" />
        </p>
      </div>

      <ul className={styles.facts} aria-label="Resumen de la semana">
        {view.facts.map((fact) => (
          <li key={fact.id}>{fact.text}</li>
        ))}
      </ul>
      {view.earned.length ? (
        <p className={styles.earned}>
          <Icon name="sparkles" size={16} />
          <span>{view.earned.join(' · ')}</span>
        </p>
      ) : null}

      <div className={styles.actions}>
        <Button variant="primary" size="sm" loading={dismiss.isPending} onClick={() => dismiss.mutate(summary.weekStart)}>
          Entendido
        </Button>
        <Button variant="ghost" size="sm" href="/progress">
          Ver mi progreso
        </Button>
        {dismiss.isError ? <span className={styles.err}>{errorMessage(dismiss.error)}</span> : null}
      </div>
    </Card>
  );
}
