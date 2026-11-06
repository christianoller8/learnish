import { useEffect, useRef, useState } from 'react';
import { Link } from 'wouter';
import { Button } from '../../design/ui/Button.jsx';
import { Banner, EmptyState, Skeleton } from '../../design/ui/Feedback.jsx';
import { errorMessage } from '../../lib/api/errors.js';
import { formatNumber } from '../../lib/utils/format.js';
import { formatLongDate } from '../../lib/utils/dates.js';
import { plural } from '../../lib/utils/plural.js';
import { useSkeletonGate } from '../../lib/utils/useSkeletonGate.js';
import { useAlbum } from '../achievements/queries.js';
import { TaskRow } from './TaskRow.jsx';
import { firstPending, itemComponent, planTotals, planWhy } from './planUtils.js';
import { useRegeneratePlan, useTodayPlan } from './queries.js';
import styles from './PlanPage.module.css';

/** `/plan`: today's plan in full, with progress per item, the reason behind each one and "Regenerar plan". */
export default function PlanPage() {
  const plan = useTodayPlan();
  const album = useAlbum();
  const regenerate = useRegeneratePlan();
  const showSkeleton = useSkeletonGate(plan.isPending);
  const [justDone, setJustDone] = useState(false);

  const doneTimer = useRef(0);
  useEffect(() => () => clearTimeout(doneTimer.current), []);
  const onRegenerate = () =>
    regenerate.mutate(undefined, {
      onSuccess: () => {
        setJustDone(true);
        clearTimeout(doneTimer.current);
        doneTimer.current = setTimeout(() => setJustDone(false), 1200);
      },
    });

  const data = plan.data;
  const totals = planTotals(data?.items);
  const next = firstPending(data?.items);

  return (
    <div className={styles.page}>
      <header className={styles.head}>
        <div>
          <h1 className="t-h2">Plan de hoy</h1>
          {data ? (
            <p className={styles.summary}>
              {totals.count === 0
                ? 'Hoy no hay tareas.'
                : `${plural(totals.count, 'tarea', 'tareas')}, ${formatNumber(Math.round(totals.minutes))} min, ≈ ${formatNumber(totals.xp)} XP`}
              {data.date ? <span className={styles.date}>{formatLongDate(data.date)}</span> : null}
            </p>
          ) : null}
        </div>
        <div className={styles.actions}>
          <Button
            variant="secondary"
            icon="refresh"
            onClick={onRegenerate}
            loading={regenerate.isPending}
            done={justDone}
            doneLabel="Plan rehecho"
            disabled={!data}
          >
            Regenerar plan
          </Button>
          {next ? (
            <Button variant="primary" icon="play" href={next.route}>
              Empezar el plan de hoy
            </Button>
          ) : null}
        </div>
      </header>

      {regenerate.isError ? (
        <Banner kind="error" title="No he podido rehacer el plan">
          {errorMessage(regenerate.error)}
        </Banner>
      ) : null}

      {plan.isError ? (
        <Banner
          kind="error"
          title="No he podido cargar el plan"
          action={
            <Button size="sm" onClick={() => plan.refetch()}>
              Reintentar
            </Button>
          }
        >
          {errorMessage(plan.error)}
        </Banner>
      ) : showSkeleton ? (
        <div className={styles.skeletons} aria-hidden="true">
          {[0, 1, 2, 3].map((i) => (
            <Skeleton key={i} height={64} />
          ))}
        </div>
      ) : data && data.items.length === 0 ? (
        <EmptyState
          icon="calendar"
          title="Hoy no hay tareas pendientes"
          text="Has cumplido el plan de hoy o es un día de descanso. Practica por tu cuenta si te apetece."
          action={
            <Button href="/practice" variant="secondary">
              Ir a Práctica
            </Button>
          }
        />
      ) : data ? (
        <>
          <div className={styles.list} role="list" aria-label="Tareas de hoy">
            {data.items.map((item, index) => {
              const component = itemComponent(item, album.data);
              return (
                <div role="listitem" key={item.id}>
                  <TaskRow item={item} component={component} why={planWhy(item, data, component)} index={index} />
                </div>
              );
            })}
          </div>
          {totals.pending === 0 ? (
            <p className={styles.note}>
              Plan completo. <Link href="/achievements">Mira tu álbum</Link> o practica algo más.
            </p>
          ) : (
            <p className={styles.note}>
              Te quedan {plural(totals.pending, 'tarea', 'tareas')}: unos {formatNumber(Math.round(totals.pendingMinutes))} min y ≈ {formatNumber(totals.pendingXp)} XP.
            </p>
          )}
        </>
      ) : null}
    </div>
  );
}
