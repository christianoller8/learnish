import { useState } from 'react';
import { Link } from 'wouter';
import { Shape } from '../../design/icons/Icon.jsx';
import { SKILL_ORDER, skillMeta, skillVar } from '../../design/skills.js';
import { Button } from '../../design/ui/Button.jsx';
import { SectionHead } from '../../design/ui/Card.jsx';
import { Banner, EmptyState, Skeleton } from '../../design/ui/Feedback.jsx';
import { SegmentedControl } from '../../design/ui/Field.jsx';
import { Progress } from '../../design/ui/Progress.jsx';
import { Pill } from '../../design/ui/Tags.jsx';
import { errorMessage } from '../../lib/api/errors.js';
import { useGamification } from '../../lib/query/hooks.js';
import { useQueryParams } from '../../lib/router/useQueryParams.js';
import { cx } from '../../lib/utils/cx.js';
import { dayKey } from '../../lib/utils/dates.js';
import { formatDecimal, formatMinutes, formatNumber, formatPercent } from '../../lib/utils/format.js';
import { useSkeletonGate } from '../../lib/utils/useSkeletonGate.js';
import { ActivityChart } from '../dashboard/ActivityChart.jsx';
import { cleanTitle } from '../achievements/albumUtils.js';
import { AccuracyLine } from './AccuracyLine.jsx';
import { AnswerStrip } from './AnswerStrip.jsx';
import { Heatmap } from './Heatmap.jsx';
import { MockScale } from './MockScale.jsx';
import { MockTrend } from './MockTrend.jsx';
import { ReadinessCard } from './ReadinessCard.jsx';
import { SkillSmallMultiples } from './SkillSmallMultiples.jsx';
import { cambridgeBand, rangeToDays, sortTypes, trendSummary } from './progressUtils.js';
import { useAnswerStrip, useComponentSeries, useProgressHistory, useProgressSummary } from './queries.js';
import styles from './ProgressPage.module.css';

const RANGES = [
  { value: '30', label: '30 días' },
  { value: '90', label: '90 días' },
  { value: 'all', label: 'Todo' },
];
const HEAT_DAYS = 112;

function Block({ id, title, meta, children }) {
  return (
    <section aria-labelledby={id} className={styles.block}>
      <SectionHead title={title} id={id} meta={meta} />
      {children}
    </section>
  );
}

function ErrorBlock({ query, what }) {
  return (
    <Banner
      kind="error"
      title={`No he podido cargar ${what}`}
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

function ComponentRows({ summary, selected }) {
  const byId = new Map(summary.components.map((c) => [c.id, c]));
  return (
    <ul className={styles.components}>
      {SKILL_ORDER.map((id, i) => {
        const c = byId.get(id);
        const meta = skillMeta(id);
        const has = c && c.count > 0;
        const rubric = (id === 'writing' || id === 'speaking') && c?.averageCriterion != null;
        return (
          <li key={id} className={cx(styles.comp, selected === id && styles.selected)} style={{ '--i': i }} aria-current={selected === id ? 'true' : undefined}>
            <span className={styles.compName}>
              <span style={{ color: skillVar(id) }} className={styles.shape}>
                <Shape shape={meta.shape} size={16} />
              </span>
              {meta.label}
            </span>
            <span className={styles.compBar}>
              {has ? (
                <Progress id={`prog-${id}`} variant="component" component={id} value={c.accuracy} label={`${meta.label}: acierto`} valueText={formatPercent(c.accuracy * 100)} height={10} />
              ) : (
                <span className={styles.noData}>Sin datos todavía</span>
              )}
            </span>
            <span className={cx(styles.compPct, 'num')}>{has ? formatPercent(c.accuracy * 100) : '—'}</span>
            <span className={styles.compCount}>
              {has ? (rubric ? `Rúbrica ${formatDecimal(c.averageCriterion)} de 5` : `${formatNumber(c.count)} respuestas`) : ''}
            </span>
            <span className={styles.compScale}>
              {c?.estimatedScale != null ? (
                <>
                  <b className="t-num">≈ {c.estimatedScale}</b>
                  <small>{cambridgeBand(c.estimatedScale)}</small>
                </>
              ) : (
                <small>Sin estimación todavía</small>
              )}
            </span>
          </li>
        );
      })}
    </ul>
  );
}

function TypeTable({ summary, component, onClear }) {
  const rows = sortTypes(summary.types).filter((t) => !component || t.component === component);
  const weakest = summary.weakest?.type;
  return (
    <>
      {component ? (
        <p className={styles.filtered}>
          Mostrando solo {skillMeta(component).label}.{' '}
          <button type="button" className={styles.linkBtn} onClick={onClear}>
            Quitar filtro
          </button>
        </p>
      ) : null}
      <div className={styles.tableWrap}>
        <table className={styles.table}>
          <caption className="sr-only">Acierto por tipo de tarea</caption>
          <thead>
            <tr>
              <th scope="col">Tipo de tarea</th>
              <th scope="col">Acierto</th>
              <th scope="col">Respuestas</th>
              <th scope="col">Tareas</th>
              <th scope="col">
                <span className="sr-only">Acción</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((t) => (
              <tr key={t.type}>
                <th scope="row">
                  <span className={styles.typeName}>
                    <span style={{ color: skillVar(t.component) }} className={styles.shape}>
                      <Shape shape={skillMeta(t.component).shape} size={12} />
                    </span>
                    {cleanTitle(t.titleEs)}
                    {weakest === t.type ? <Pill kind="focus">Prioridad</Pill> : null}
                  </span>
                </th>
                <td>{t.count > 0 ? formatPercent(t.accuracy * 100) : '—'}</td>
                <td>{formatNumber(t.count)}</td>
                <td>
                  {t.tasksCompleted} de {t.tasksTotal}
                </td>
                <td className={styles.act}>
                  <Link href={`/practice/type/${t.type}`} className={styles.practice}>
                    Practicar<span className="sr-only"> {cleanTitle(t.titleEs)}</span>
                  </Link>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}

function Series({ days }) {
  const query = useComponentSeries(days);
  const gate = useSkeletonGate(query.isPending);
  if (query.isError) return <ErrorBlock query={query} what="la tendencia por componente" />;
  if (!query.data) return gate ? <Skeleton height={300} className={styles.chartSkeleton} /> : null;
  return <SkillSmallMultiples data={query.data} />;
}

function Strip({ days }) {
  const [component, setComponent] = useState(null);
  const query = useAnswerStrip({ component: component ?? undefined, days, limit: component ? 200 : undefined });
  const gate = useSkeletonGate(query.isPending);
  if (query.isError) return <ErrorBlock query={query} what="tus respuestas" />;
  if (!query.data) return gate ? <Skeleton height={140} className={styles.chartSkeleton} /> : null;
  return <AnswerStrip items={query.data.items} component={component} onComponent={setComponent} />;
}

/** `/progress`: five components with estimated scale, trend, calendar, types, mock exams and totals. */
export default function ProgressPage() {
  const [range, setRange] = useState('30');
  const [params, setParams] = useQueryParams();
  const component = SKILL_ORDER.includes(params.get('component')) ? params.get('component') : null;
  const days = rangeToDays(range);

  const summary = useProgressSummary(days);
  const history = useProgressHistory(days ? Math.max(days, HEAT_DAYS) : 365);
  const gamification = useGamification();
  const gate = useSkeletonGate(summary.isPending);
  const today = dayKey();

  const all = history.data?.days ?? [];
  const windowed = days ? all.slice(-days) : all;
  const heat = all.slice(-HEAT_DAYS);
  const trend = trendSummary(windowed);
  const empty = summary.data && summary.data.totals.firstAttempts === 0 && summary.data.totals.reviewAnswers === 0;

  return (
    <div className={styles.page}>
      <header className={styles.head}>
        <div>
          <h1 className="t-h2">Progreso</h1>
          <p className={styles.lead}>Solo cuentan los primeros intentos. Las repeticiones suman XP, no acierto.</p>
        </div>
        <SegmentedControl label="Periodo" value={range} onChange={setRange} options={RANGES} />
      </header>

      {empty ? (
        <EmptyState
          icon="chart"
          title="Aún no hay datos"
          text="Termina tu primera tarea y aquí verás tu evolución."
          action={
            <Button variant="primary" href="/plan">
              Empezar el plan de hoy
            </Button>
          }
        />
      ) : (
        <>
          <Block id="ready-title" title="¿Llegas al examen?" meta={<small>Estimación orientativa</small>}>
            <ReadinessCard />
          </Block>

          <Block id="components-title" title="Cinco componentes" meta={<small>Escala estimada: estimación orientativa</small>}>
            {summary.isError ? (
              <ErrorBlock query={summary} what="tu progreso" />
            ) : !summary.data ? (
              gate ? (
                <div className={styles.skeletons} aria-hidden="true">
                  {[0, 1, 2, 3, 4].map((i) => (
                    <Skeleton key={i} height={48} />
                  ))}
                </div>
              ) : null
            ) : (
              <ComponentRows summary={summary.data} selected={component} />
            )}
          </Block>

          <Block id="series-title" title="Tendencia por componente" meta={<small>Acierto semanal en el primer intento</small>}>
            <Series days={days} />
          </Block>

          <div className={styles.two}>
            <Block id="trend-title" title={trend.title} meta={<small>Acierto diario</small>}>
              {history.isError ? (
                <ErrorBlock query={history} what="tu historial" />
              ) : !history.data ? (
                <Skeleton height={220} className={styles.chartSkeleton} />
              ) : trend.kind === 'none' && !windowed.some((d) => d.firstMax > 0) ? (
                <EmptyState icon="trend-up" title="Aún no hay datos" text="Responde preguntas por primera vez y verás la línea." />
              ) : (
                <AccuracyLine days={windowed} />
              )}
            </Block>
            <Block id="xp-title" title="XP por día" meta={<small>Últimos 30 días</small>}>
              {history.data ? (
                <ActivityChart days={all.slice(-30)} goalXp={gamification.data?.dailyGoal.goalXp ?? 50} today={today} title="XP por día" />
              ) : !history.isError ? (
                <Skeleton height={196} className={styles.chartSkeleton} />
              ) : null}
            </Block>
          </div>

          <Block id="calendar-title" title="Calendario de estudio" meta={<small>16 semanas</small>}>
            {history.data ? <Heatmap days={heat} today={today} /> : !history.isError ? <Skeleton height={120} className={styles.chartSkeleton} /> : null}
          </Block>

          <Block id="strip-title" title="Tira de respuestas" meta={<small>Cada raya, una respuesta en primer intento</small>}>
            <Strip days={days} />
          </Block>

          <Block id="types-title" title="Dónde reforzar" meta={<small>Por tipo de tarea</small>}>
            {summary.data ? <TypeTable summary={summary.data} component={component} onClear={() => setParams({ component: null })} /> : null}
          </Block>

          <Block id="mocks-title" title="Simulacros" meta={<small>Nota estimada por intento</small>}>
            {summary.data ? (
              summary.data.mocks.length === 0 ? (
                <EmptyState
                  icon="stopwatch"
                  title="Aún no has hecho ningún simulacro"
                  text="Son 3 h 30 min. Busca una tarde tranquila."
                  action={<Button href="/exams">Ver simulacros</Button>}
                />
              ) : (
                <>
                  <MockTrend mocks={summary.data.mocks} />
                  <MockScale mocks={summary.data.mocks} />
                </>
              )
            ) : null}
          </Block>

          {summary.data ? (
            <Block id="totals-title" title="En total" meta={<small>Todo el historial</small>}>
              <dl className={styles.totals}>
                {[
                  ['Respuestas en primer intento', summary.data.totals.firstAttempts],
                  ['Respuestas de repaso', summary.data.totals.reviewAnswers],
                  ['Tareas terminadas', summary.data.totals.tasksCompleted],
                  ['Redacciones entregadas', summary.data.totals.writingSubmitted],
                  ['Partes de Speaking evaluadas', summary.data.totals.speakingAssessed],
                  ['Tarjetas repasadas', summary.data.totals.vocabReviews],
                  ['Simulacros completos', summary.data.totals.mocksCompleted],
                ].map(([label, value]) => (
                  <div key={label}>
                    <dt>{label}</dt>
                    <dd className="t-num-xl">{formatNumber(value)}</dd>
                  </div>
                ))}
                {gamification.data ? (
                  <div>
                    <dt>Tiempo estimado esta semana</dt>
                    <dd className="t-num-xl">{formatMinutes(gamification.data.week.studyMinutes)}</dd>
                  </div>
                ) : null}
              </dl>
            </Block>
          ) : null}
        </>
      )}
    </div>
  );
}
