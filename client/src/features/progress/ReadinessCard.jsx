import { Link } from 'wouter';
import { Icon, Shape } from '../../design/icons/Icon.jsx';
import { Button } from '../../design/ui/Button.jsx';
import { Banner, Skeleton } from '../../design/ui/Feedback.jsx';
import { skillMeta, skillVar } from '../../design/skills.js';
import { errorMessage } from '../../lib/api/errors.js';
import { cx } from '../../lib/utils/cx.js';
import { formatLongDate } from '../../lib/utils/dates.js';
import { plural } from '../../lib/utils/plural.js';
import { useSkeletonGate } from '../../lib/utils/useSkeletonGate.js';
import { readinessView, targetLabel } from './charts.js';
import { useReadiness } from './queries.js';
import { SCALE_MAX, SCALE_MIN } from './progressUtils.js';
import styles from './ReadinessCard.module.css';

const TICKS = [140, 160, 173, 180];
const pct = (value) => `${((value - SCALE_MIN) / (SCALE_MAX - SCALE_MIN)) * 100}%`;

function gapText(gap) {
  if (gap > 0) return `${plural(gap, 'punto', 'puntos')} por debajo`;
  if (gap < 0) return `${plural(-gap, 'punto', 'puntos')} por encima`;
  return 'Justo en el objetivo';
}

function Meter({ view }) {
  return (
    <div className={styles.meter} aria-hidden="true">
      <div className={styles.track}>
        {view.estimate ? <span className={cx(styles.fill, styles[`fill_${view.tone}`])} style={{ width: `${view.estimate.position * 100}%` }} /> : null}
        {TICKS.map((t) => (
          <i key={t} className={styles.tick} style={{ left: pct(t) }} />
        ))}
        {view.projected ? <span className={styles.projected} style={{ left: `${view.projected.position * 100}%` }} /> : null}
        {view.target ? <span className={styles.target} style={{ left: `${view.target.position * 100}%` }} /> : null}
        {view.estimate ? <span className={styles.estimate} style={{ left: `${view.estimate.position * 100}%` }} /> : null}
      </div>
      <div className={styles.labels}>
        <span style={{ left: 0 }}>{SCALE_MIN}</span>
        {TICKS.map((t) => (
          <span key={t} style={{ left: pct(t) }}>
            {t}
          </span>
        ))}
        <span style={{ left: '100%' }}>{SCALE_MAX}</span>
      </div>
    </div>
  );
}

/**
 * "¿Llegas al B2?" (R9): the estimate against the chosen target, with the trend and the projection to the
 * exam day. The server owns the rules; this only shows them, always as an orienting estimate.
 */
export function ReadinessCard() {
  const query = useReadiness();
  const showSkeleton = useSkeletonGate(query.isPending);

  if (query.isError) {
    return (
      <Banner
        kind="error"
        title="No he podido calcular si llegas"
        action={
          <Button size="sm" onClick={() => query.refetch()}>
            Reintentar
          </Button>
        }
      >
        {errorMessage(query.error)}
      </Banner>
    );
  }
  if (!query.data) return showSkeleton ? <Skeleton height={190} className={styles.skeleton} /> : <div className={styles.skeleton} aria-busy="true" />;

  const r = query.data;
  const view = readinessView(r);
  const goal = targetLabel(r.target);

  return (
    <div className={cx(styles.card, styles[`tone_${view.tone}`])}>
      <div className={styles.main}>
        <p className={styles.status}>
          <Icon name={view.icon} size={18} />
          <b>{view.label}</b>
          {r.status === 'behind' && r.gap != null ? <span>{plural(r.gap, 'punto', 'puntos')}</span> : null}
        </p>
        {view.estimate ? (
          <p className={styles.estimateLine}>
            <span className={cx('t-display', styles.big)}>{view.estimate.value}</span>
            <span className={styles.of}>
              de {r.target} para el {goal}
            </span>
          </p>
        ) : null}
        <p className={styles.message}>{r.messageEs}</p>
        <p className={styles.tag}>Estimación orientativa. No es una nota oficial.</p>
      </div>

      <div className={styles.side}>
        {view.estimate ? <Meter view={view} /> : null}
        <dl className={styles.facts}>
          {view.sourceText ? (
            <div>
              <dt>Origen</dt>
              <dd>{view.sourceText}</dd>
            </div>
          ) : null}
          {view.trendText ? (
            <div>
              <dt>Tendencia</dt>
              <dd>{view.trendText}</dd>
            </div>
          ) : null}
          {view.projectionText ? (
            <div>
              <dt>Proyección</dt>
              <dd>
                {view.projectionText}
                {r.examDate ? ` (${formatLongDate(r.examDate, { year: true })})` : ''}
              </dd>
            </div>
          ) : null}
        </dl>
        {view.estimate ? (
          <p className={styles.legend}>
            <span>
              <i className={styles.keyEstimate} /> Tu estimación
            </span>
            <span>
              <i className={styles.keyTarget} /> Objetivo
            </span>
            {view.projected ? (
              <span>
                <i className={styles.keyProjected} /> Día del examen
              </span>
            ) : null}
          </p>
        ) : null}
      </div>

      {view.components.length ? (
        <ul className={styles.components} aria-label="Distancia al objetivo por componente">
          {view.components.map((c) => {
            const meta = skillMeta(c.id);
            return (
              <li key={c.id} className={cx(c.id === r.weakest && styles.weakest)}>
                <span className={styles.compName}>
                  <span style={{ color: skillVar(c.id) }} className={styles.shape}>
                    <Shape shape={meta.shape} size={12} />
                  </span>
                  {meta.label}
                </span>
                <b className="t-num">{c.estimatedScale}</b>
                <small>{gapText(c.gap)}</small>
              </li>
            );
          })}
        </ul>
      ) : null}

      {r.status === 'insufficient-data' ? (
        <div className={styles.actions}>
          <Button variant="secondary" href="/exams">
            Ver simulacros
          </Button>
          <Button variant="ghost" href="/plan">
            Practicar hoy
          </Button>
        </div>
      ) : r.weakest ? (
        <p className={styles.more}>
          <Link href={`/progress?component=${r.weakest}`}>Ver dónde reforzar {skillMeta(r.weakest).label}</Link>
        </p>
      ) : null}
    </div>
  );
}
