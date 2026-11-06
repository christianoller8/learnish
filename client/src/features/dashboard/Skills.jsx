import { Link } from 'wouter';
import { Shape } from '../../design/icons/Icon.jsx';
import { SKILL_ORDER, skillMeta, skillVar } from '../../design/skills.js';
import { Button } from '../../design/ui/Button.jsx';
import { SectionHead } from '../../design/ui/Card.jsx';
import { Banner, Skeleton } from '../../design/ui/Feedback.jsx';
import { Ring } from '../../design/ui/Progress.jsx';
import { Pill } from '../../design/ui/Tags.jsx';
import { errorMessage } from '../../lib/api/errors.js';
import { formatDecimal } from '../../lib/utils/format.js';
import { plural } from '../../lib/utils/plural.js';
import { useSkeletonGate } from '../../lib/utils/useSkeletonGate.js';
import { ringValue } from './dashboardUtils.js';
import styles from './Skills.module.css';

function metaFor(component) {
  if (!component || component.count === 0) return 'Sin datos todavía';
  if ((component.id === 'writing' || component.id === 'speaking') && component.averageCriterion != null) {
    return `Rúbrica ${formatDecimal(component.averageCriterion)} de 5`;
  }
  return plural(component.count, 'respuesta', 'respuestas');
}

/**
 * "Destrezas": the five accuracy rings (first attempts, last 30 days). The focus component carries the
 * "Prioridad" pill. Each card opens Progreso filtered by that component.
 * @param {{ query: import('@tanstack/react-query').UseQueryResult<any>, focusComponent?: string }} props
 */
export function Skills({ query, focusComponent }) {
  const showSkeleton = useSkeletonGate(query.isPending);
  const byId = new Map((query.data?.components ?? []).map((c) => [c.id, c]));

  return (
    <section aria-labelledby="skills-title" className={styles.section}>
      <SectionHead title="Destrezas" id="skills-title" meta={<small>Acierto en el primer intento, últimos 30 días</small>} />
      {query.isError ? (
        <Banner
          kind="error"
          title="No he podido cargar tus destrezas"
          action={
            <Button size="sm" onClick={() => query.refetch()}>
              Reintentar
            </Button>
          }
        >
          {errorMessage(query.error)}
        </Banner>
      ) : !query.data && !showSkeleton ? null : (
        <ul className={styles.rings}>
          {SKILL_ORDER.map((id, i) => {
            const meta = skillMeta(id);
            const component = byId.get(id);
            return (
              <li key={id} style={{ '--i': i }} className={styles.item}>
                {!query.data ? (
                  <div className={styles.card} aria-hidden="true">
                    <Skeleton shape="circle" width={96} />
                    <Skeleton height={16} width="70%" />
                  </div>
                ) : (
                  <Link href={`/progress?component=${id}`} className={styles.card}>
                    <Ring value={ringValue(component)} component={id} />
                    <span className={styles.name}>
                      <span style={{ color: skillVar(id) }} className={styles.shape}>
                        <Shape shape={meta.shape} size={14} />
                      </span>
                      {meta.label}
                    </span>
                    <span className={styles.meta}>
                      {metaFor(component)}
                      {focusComponent === id ? <Pill kind="focus">Prioridad</Pill> : null}
                    </span>
                  </Link>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
