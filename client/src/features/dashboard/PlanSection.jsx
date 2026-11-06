import { Icon } from '../../design/icons/Icon.jsx';
import { Button } from '../../design/ui/Button.jsx';
import { Card, SectionHead } from '../../design/ui/Card.jsx';
import { Banner, EmptyState, Skeleton } from '../../design/ui/Feedback.jsx';
import { Menu } from '../../design/ui/Menu.jsx';
import { errorMessage } from '../../lib/api/errors.js';
import { formatNumber } from '../../lib/utils/format.js';
import { plural } from '../../lib/utils/plural.js';
import { useSkeletonGate } from '../../lib/utils/useSkeletonGate.js';
import { TaskRow } from '../plan/TaskRow.jsx';
import { itemComponent, planTotals } from '../plan/planUtils.js';
import { useRegeneratePlan } from '../plan/queries.js';
import styles from './PlanSection.module.css';

/**
 * "Plan de hoy" block of Inicio: up to six task rows, minutes and XP, a menu to regenerate.
 * @param {{ query: import('@tanstack/react-query').UseQueryResult<any>, album?: any }} props
 */
export function PlanSection({ query, album }) {
  const regenerate = useRegeneratePlan();
  const showSkeleton = useSkeletonGate(query.isPending);
  const plan = query.data;
  const totals = planTotals(plan?.items);

  const meta = plan ? (
    <>
      <span>
        {plural(totals.count, 'tarea', 'tareas')}, {formatNumber(Math.round(totals.minutes))} min
      </span>
      <Menu
        label="Opciones del plan"
        trigger={<Button variant="ghost" size="sm" icon="more" label="Opciones del plan" />}
        items={[
          { label: 'Regenerar plan', icon: 'refresh', onSelect: () => regenerate.mutate() },
          { label: 'Ver el plan completo', icon: 'calendar', href: '/plan' },
        ]}
      />
    </>
  ) : null;

  return (
    <section aria-labelledby="plan-title" className={styles.section}>
      <SectionHead title="Plan de hoy" id="plan-title" meta={meta} />
      {query.isError ? (
        <Banner
          kind="error"
          title="No he podido cargar el plan"
          action={
            <Button size="sm" onClick={() => query.refetch()}>
              Reintentar
            </Button>
          }
        >
          {errorMessage(query.error)}
        </Banner>
      ) : !plan ? (
        showSkeleton ? (
          <div className={styles.skeletons} aria-hidden="true">
            {[0, 1, 2, 3].map((i) => (
              <Skeleton key={i} height={64} />
            ))}
          </div>
        ) : null
      ) : plan.items.length === 0 ? (
        <EmptyState icon="calendar" title="Hoy no hay tareas" text="Tu plan está vacío. Practica lo que quieras desde Práctica." action={<Button href="/practice">Ir a Práctica</Button>} />
      ) : (
        <>
          <div role="list" aria-label="Tareas de hoy" className={styles.list}>
            {plan.items.slice(0, 6).map((item, index) => (
              <div role="listitem" key={item.id}>
                <TaskRow item={item} component={itemComponent(item, album)} index={index} />
              </div>
            ))}
          </div>
          {regenerate.isError ? (
            <Banner kind="error" title="No he podido rehacer el plan">
              {errorMessage(regenerate.error)}
            </Banner>
          ) : null}
          {totals.pending === 0 ? (
            <Card variant="well" className={styles.allDone}>
              <Icon name="check-circle" size={20} />
              <span>Plan completado. Lo que hagas ahora es extra.</span>
            </Card>
          ) : null}
        </>
      )}
    </section>
  );
}
