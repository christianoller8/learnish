import { Shape } from '../../design/icons/Icon.jsx';
import { skillMeta, skillTintVar } from '../../design/skills.js';
import { Button } from '../../design/ui/Button.jsx';
import { Card, SectionHead } from '../../design/ui/Card.jsx';
import { Skeleton } from '../../design/ui/Feedback.jsx';
import { formatPercent } from '../../lib/utils/format.js';
import { useSkeletonGate } from '../../lib/utils/useSkeletonGate.js';
import { typeShort } from './dashboardUtils.js';
import styles from './WeakSpot.module.css';

/**
 * "Dónde reforzar": the weakest task type of the focus component (summary.weakest), or a nudge when there
 * is not enough data yet. The well takes the component's tint.
 * @param {{ query: import('@tanstack/react-query').UseQueryResult<any>, focusComponent?: string, nextRoute?: string }} props
 */
export function WeakSpot({ query, focusComponent, nextRoute }) {
  const showSkeleton = useSkeletonGate(query.isPending);
  const data = query.data;
  const weakest = data?.weakest ?? null;
  const component = weakest?.component ?? focusComponent ?? 'reading';
  const meta = skillMeta(component);
  const type = weakest ? data.types.find((t) => t.type === weakest.type) : null;

  return (
    <section aria-labelledby="weak-title" className={styles.section}>
      <SectionHead title="Dónde reforzar" id="weak-title" />
      <Card variant="well" tint={skillTintVar(component)} className={styles.well}>
        {query.isError ? (
          <p>No he podido calcular tu punto débil. Vuelve a cargar la página en un momento.</p>
        ) : !data ? (
          showSkeleton ? (
            <div className={styles.skeleton} aria-hidden="true">
              <Skeleton height={20} width="50%" />
              <Skeleton height={46} width="40%" />
              <Skeleton height={44} />
            </div>
          ) : null
        ) : (
          <>
            <div className={styles.name}>
              <span style={{ color: `var(--skill-${meta.cssKey})` }} className={styles.shape}>
                <Shape shape={meta.shape} size={16} />
              </span>
              {meta.label}
            </div>
            {weakest && type ? (
              <>
                <div className={`${styles.value} t-num-xl`}>{formatPercent(weakest.recentAccuracy * 100)}</div>
                <p>
                  {typeShort(type.titleEs)} baja tu media: {formatPercent(weakest.recentAccuracy * 100)} en los últimos {weakest.recentCount} ítems.
                </p>
                <Button variant="secondary" href={`/practice/type/${weakest.type}`}>
                  Practicar {typeShort(type.titleEs)}
                </Button>
              </>
            ) : (
              <>
                <div className={`${styles.value} t-num-xl`} aria-hidden="true">
                  —
                </div>
                <p>Aún no hay datos para señalar un punto débil. Termina un par de tareas y aquí verás dónde sumar más.</p>
                <Button variant="secondary" href={nextRoute ?? '/practice'}>
                  {nextRoute ? 'Empezar el plan de hoy' : 'Ir a Práctica'}
                </Button>
              </>
            )}
          </>
        )}
      </Card>
    </section>
  );
}
