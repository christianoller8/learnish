import { useId, useState } from 'react';
import { Shape } from '../../design/icons/Icon.jsx';
import { Button } from '../../design/ui/Button.jsx';
import { skillMeta, skillVar } from '../../design/skills.js';
import { cx } from '../../lib/utils/cx.js';
import { formatPercent } from '../../lib/utils/format.js';
import { plural } from '../../lib/utils/plural.js';
import { useElementWidth } from '../dashboard/useElementWidth.js';
import { panelGeometry, panelTrend, weekLabel } from './charts.js';
import { segmentPath } from './progressUtils.js';
import styles from './SkillSmallMultiples.module.css';

const HEIGHT = 132;

function trendWords(trend) {
  if (trend.kind === 'up') return `Sube ${plural(trend.points, 'punto', 'puntos')}`;
  if (trend.kind === 'down') return `Baja ${plural(trend.points, 'punto', 'puntos')}`;
  if (trend.kind === 'flat') return 'Estable';
  return '';
}

function Panel({ entry, weeks, index }) {
  const [wrapRef, width] = useElementWidth(260);
  const [active, setActive] = useState(null);
  const uid = useId().replace(/:/g, '');
  const meta = skillMeta(entry.component);
  const geo = panelGeometry({ weeks, points: entry.points, width, height: HEIGHT });
  const trend = panelTrend(entry.points);
  const withData = geo.points.filter((p) => p.hasData);
  const last = withData[withData.length - 1];
  const tipPoint = active != null ? geo.points[active] : null;
  const labelEvery = Math.max(1, Math.ceil(weeks.length / Math.max(2, Math.floor(width / 64))));

  return (
    <li className={styles.panel} style={{ '--i': index, '--c': skillVar(entry.component) }}>
      <header className={styles.head}>
        <h3 className={styles.name}>
          <span className={styles.shape} style={{ color: skillVar(entry.component) }}>
            <Shape shape={meta.shape} size={14} />
          </span>
          {entry.labelEs ?? meta.label}
        </h3>
        {geo.hasData ? (
          <p className={styles.latest}>
            <b className="t-num">{formatPercent(last.accuracy * 100)}</b>
            {trend.kind !== 'none' ? <small className={cx(styles.trend, styles[`trend_${trend.kind}`])}>{trendWords(trend)}</small> : null}
          </p>
        ) : null}
      </header>

      <div className={styles.area} ref={wrapRef} onMouseLeave={() => setActive(null)}>
        {geo.hasData ? (
          <>
            <svg width={width} height={HEIGHT} viewBox={`0 0 ${width} ${HEIGHT}`} role="img" aria-labelledby={`${uid}-d`} className={styles.chart}>
              <desc id={`${uid}-d`}>
                {`${meta.label}, acierto semanal en el primer intento: ${withData.map((p) => `semana del ${weekLabel(p.week)} ${formatPercent(p.accuracy * 100)}`).join(', ')}.`}
              </desc>
              {geo.yTicks.map((t) => (
                <g key={t.value}>
                  <line className={t.value === 0 ? styles.base : styles.gridline} x1={geo.plot.x} x2={geo.plot.x + geo.plot.w} y1={t.y} y2={t.y} />
                  <text className={styles.axis} x={geo.plot.x - 6} y={t.y + 4} textAnchor="end">
                    {t.value}
                  </text>
                </g>
              ))}
              {geo.segments.map((segment, i) =>
                segment.length > 1 ? <path key={i} className={styles.line} d={segmentPath(segment)} pathLength="1" /> : null,
              )}
              {geo.points.map((p, i) =>
                p.hasData ? <circle key={p.week} className={cx(styles.dot, active === i && styles.dotActive)} cx={p.x} cy={p.y} r={active === i ? 5 : 3.5} /> : null,
              )}
              {geo.points.map((p, i) =>
                i % labelEvery === 0 ? (
                  <text key={`l${p.week}`} className={styles.axis} x={p.x} y={HEIGHT - 6} textAnchor={i === 0 ? 'start' : 'middle'}>
                    {weekLabel(p.week)}
                  </text>
                ) : null,
              )}
              {geo.points.map((p, i) => {
                const slot = geo.plot.w / Math.max(1, weeks.length - 1);
                return p.hasData ? (
                  <rect
                    key={`h${p.week}`}
                    className={styles.hit}
                    x={p.x - slot / 2}
                    y={0}
                    width={slot}
                    height={HEIGHT - 16}
                    tabIndex={0}
                    aria-label={`${meta.label}, semana del ${weekLabel(p.week)}: ${formatPercent(p.accuracy * 100)} de acierto en ${plural(p.count, 'respuesta', 'respuestas')}`}
                    onMouseEnter={() => setActive(i)}
                    onFocus={() => setActive(i)}
                    onBlur={() => setActive((cur) => (cur === i ? null : cur))}
                  />
                ) : null;
              })}
            </svg>
            <div
              className={cx(styles.tip, tipPoint && styles.tipOn)}
              style={tipPoint ? { left: Math.min(Math.max(tipPoint.x, 64), width - 64), top: tipPoint.y } : undefined}
              aria-hidden="true"
            >
              {tipPoint ? (
                <>
                  <b>Semana del {weekLabel(tipPoint.week)}</b>
                  <span>
                    {formatPercent(tipPoint.accuracy * 100)} · {plural(tipPoint.count, 'respuesta', 'respuestas')}
                  </span>
                </>
              ) : null}
            </div>
          </>
        ) : (
          <p className={styles.empty}>Aún sin datos</p>
        )}
      </div>
    </li>
  );
}

/**
 * Five panels, one per component, each with its weekly first-attempt accuracy on the same 0 to 100 % axis and
 * the same weeks, so they compare at a glance (DESIGN.md §7.2). Writing and Speaking come from the self-assessment.
 * @param {{ data: import('../../lib/api/types.js').ComponentSeries }} props
 */
export function SkillSmallMultiples({ data }) {
  const [table, setTable] = useState(false);
  const tableId = useId();
  const { weeks, series } = data;
  const anyData = series.some((s) => s.points.some((p) => p.accuracy != null && p.count > 0));

  return (
    <div className={styles.wrap}>
      <ul className={styles.grid} aria-label="Acierto semanal por componente">
        {series.map((entry, i) => (
          <Panel key={entry.component} entry={entry} weeks={weeks} index={i} />
        ))}
      </ul>
      {anyData ? (
        <div className={styles.foot}>
          <Button size="sm" variant="ghost" icon={table ? 'eye-off' : 'eye'} aria-expanded={table} aria-controls={tableId} onClick={() => setTable((v) => !v)}>
            {table ? 'Ocultar tabla' : 'Ver como tabla'}
          </Button>
        </div>
      ) : null}
      {table ? (
        <div className={styles.tableWrap} id={tableId}>
          <table className={styles.table}>
            <caption className="sr-only">Acierto semanal por componente</caption>
            <thead>
              <tr>
                <th scope="col">Semana</th>
                {series.map((s) => (
                  <th key={s.component} scope="col">
                    {s.labelEs ?? skillMeta(s.component).label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {weeks.map((week) => (
                <tr key={week}>
                  <th scope="row">{weekLabel(week)}</th>
                  {series.map((s) => {
                    const p = s.points.find((x) => x.week === week);
                    return <td key={s.component}>{p && p.accuracy != null && p.count > 0 ? formatPercent(p.accuracy * 100) : '—'}</td>;
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
    </div>
  );
}
