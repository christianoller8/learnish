import { useId, useState } from 'react';
import { Shape } from '../../design/icons/Icon.jsx';
import { Button } from '../../design/ui/Button.jsx';
import { Switch } from '../../design/ui/Field.jsx';
import { SKILL_ORDER, skillMeta, skillVar } from '../../design/skills.js';
import { cx } from '../../lib/utils/cx.js';
import { dayKey, formatShortDate } from '../../lib/utils/dates.js';
import { useElementWidth } from '../dashboard/useElementWidth.js';
import { MOCK_AXIS, mockAxisLines, mockTrendPoints, mockTrendTitle } from './charts.js';
import { cambridgeBand, segmentPath } from './progressUtils.js';
import styles from './MockTrend.module.css';

const HEIGHT = 230;
const PADDING = { top: 14, right: 16, bottom: 32, left: 44 };

const dateOf = (ms) => formatShortDate(dayKey(new Date(ms))).replace(/^\p{L}+,\s/u, '');

/** The five component shapes of DESIGN.md §3.3, drawn in SVG user space so they can sit on a line. */
function Marker({ shape, x, y, r = 5, color, hollow, className }) {
  const common = { className, fill: hollow ? 'var(--color-surface)' : color, stroke: color, strokeWidth: 2 };
  if (shape === 'square') return <rect {...common} x={x - r} y={y - r} width={r * 2} height={r * 2} rx={1.5} />;
  if (shape === 'diamond') return <polygon {...common} points={`${x},${y - r - 1} ${x + r + 1},${y} ${x},${y + r + 1} ${x - r - 1},${y}`} />;
  if (shape === 'triangle') return <polygon {...common} points={`${x},${y - r - 1} ${x + r + 1},${y + r} ${x - r - 1},${y + r}`} />;
  if (shape === 'capsule') return <rect {...common} x={x - r - 2} y={y - r + 1.5} width={r * 2 + 4} height={r * 2 - 3} rx={r} />;
  return <circle {...common} cx={x} cy={y} r={r} />;
}

/**
 * Estimated overall score of every finished mock on the Cambridge scale, 80 to 190, with the B1, B2, B2 grado B
 * and C1 reference lines (MEJORAS R7). The title states the change since the first mock. A mock with only some
 * papers is drawn hollow and flagged as partial. "Ver por componente" draws five lines with their shapes.
 * @param {{ mocks: import('../../lib/api/types.js').ProgressSummary['mocks'] }} props
 */
export function MockTrend({ mocks }) {
  const [wrapRef, width] = useElementWidth(640);
  const [byComponent, setByComponent] = useState(false);
  const [table, setTable] = useState(false);
  const [active, setActive] = useState(null);
  const uid = useId().replace(/:/g, '');
  const tableId = useId();

  const points = mockTrendPoints(mocks, { width, height: HEIGHT, padding: PADDING });
  const axis = mockAxisLines({ height: HEIGHT, padding: PADDING });
  const title = mockTrendTitle(points);
  const tip = active != null ? points[active] : null;
  const present = SKILL_ORDER.filter((id) => points.some((p) => p.components[id] != null));
  const plotRight = width - PADDING.right;
  const slot = points.length > 1 ? (plotRight - PADDING.left) / (points.length - 1) : plotRight - PADDING.left;

  return (
    <div className={styles.wrap}>
      <div className={styles.head}>
        <h3 className={styles.title}>{title}</h3>
        <span className={styles.badge}>Estimación</span>
      </div>

      {points.length === 0 ? null : (
        <>
          <div className={styles.area} ref={wrapRef} onMouseLeave={() => setActive(null)}>
            <svg width={width} height={HEIGHT} viewBox={`0 0 ${width} ${HEIGHT}`} role="img" aria-labelledby={`${uid}-d`} className={styles.chart}>
              <desc id={`${uid}-d`}>
                {`Nota estimada de cada simulacro: ${points.map((p) => `${dateOf(p.finishedAt)}, ${p.value}${p.partial ? ' (parcial)' : ''}`).join('; ')}.`}
              </desc>
              <line className={styles.base} x1={PADDING.left} x2={plotRight} y1={axis.baseline} y2={axis.baseline} />
              <text className={styles.axis} x={PADDING.left - 8} y={axis.baseline + 4} textAnchor="end">
                {MOCK_AXIS.min}
              </text>
              <text className={styles.axis} x={PADDING.left - 8} y={axis.top + 4} textAnchor="end">
                {MOCK_AXIS.max}
              </text>
              {axis.refs.map((ref) => (
                <g key={ref.value}>
                  <line className={ref.value === 160 ? styles.pass : styles.ref} x1={PADDING.left} x2={plotRight} y1={ref.y} y2={ref.y} />
                  <text className={styles.axis} x={PADDING.left - 8} y={ref.y + 4} textAnchor="end">
                    {ref.value}
                  </text>
                  <text className={styles.refLabel} x={plotRight} y={ref.y - 5} textAnchor="end">
                    {ref.label}
                  </text>
                </g>
              ))}

              {byComponent
                ? present.map((id) => {
                    const seg = points.filter((p) => p.components[id] != null).map((p) => ({ x: p.x, y: p.componentYs[id] }));
                    const meta = skillMeta(id);
                    return (
                      <g key={id}>
                        {seg.length > 1 ? <path className={styles.compLine} style={{ stroke: skillVar(id) }} d={segmentPath(seg)} /> : null}
                        {seg.map((s, i) => (
                          <Marker key={i} shape={meta.shape} x={s.x} y={s.y} r={4} color={skillVar(id)} />
                        ))}
                      </g>
                    );
                  })
                : (
                    <>
                      {points.length > 1 ? <path className={styles.line} d={segmentPath(points)} pathLength="1" /> : null}
                      {points.map((p, i) => (
                        <circle key={p.sessionId} className={cx(styles.dot, p.partial && styles.partial, active === i && styles.dotOn)} cx={p.x} cy={p.y} r={active === i ? 7 : 5.5} />
                      ))}
                    </>
                  )}

              {points.map((p, i) => (
                <text key={`x${p.sessionId}`} className={styles.axis} x={p.x} y={HEIGHT - 8} textAnchor={points.length === 1 ? 'middle' : i === 0 ? 'start' : i === points.length - 1 ? 'end' : 'middle'}>
                  {dateOf(p.finishedAt)}
                </text>
              ))}
              {points.map((p, i) => (
                <rect
                  key={`h${p.sessionId}`}
                  className={styles.hit}
                  x={p.x - slot / 2}
                  y={0}
                  width={slot}
                  height={HEIGHT - 20}
                  tabIndex={0}
                  aria-label={`${p.examTitle}, ${dateOf(p.finishedAt)}: ${p.value}${p.partial ? ', parcial' : ''}, ${cambridgeBand(p.value)}`}
                  onMouseEnter={() => setActive(i)}
                  onFocus={() => setActive(i)}
                  onBlur={() => setActive((cur) => (cur === i ? null : cur))}
                />
              ))}
            </svg>
            <div className={cx(styles.tip, tip && styles.tipOn)} style={tip ? { left: Math.min(Math.max(tip.x, 90), width - 90), top: tip.y } : undefined} aria-hidden="true">
              {tip ? (
                <>
                  <b>{tip.examTitle}</b>
                  <span>
                    {dateOf(tip.finishedAt)} · {tip.value}
                    {tip.partial ? ' (parcial)' : ''} · {cambridgeBand(tip.value)}
                  </span>
                </>
              ) : null}
            </div>
          </div>

          <div className={styles.foot}>
            {present.length > 0 ? (
              <span className={styles.toggle}>
                <Switch checked={byComponent} onChange={setByComponent} label="Ver por componente" />
                <span aria-hidden="true">Ver por componente</span>
              </span>
            ) : (
              <span />
            )}
            <Button size="sm" variant="ghost" icon={table ? 'eye-off' : 'eye'} aria-expanded={table} aria-controls={tableId} onClick={() => setTable((v) => !v)}>
              {table ? 'Ocultar tabla' : 'Ver como tabla'}
            </Button>
          </div>

          {byComponent ? (
            <ul className={styles.legend} aria-label="Componentes">
              {present.map((id) => (
                <li key={id}>
                  <span style={{ color: skillVar(id) }} className={styles.shape}>
                    <Shape shape={skillMeta(id).shape} size={12} />
                  </span>
                  {skillMeta(id).label}
                </li>
              ))}
            </ul>
          ) : points.some((p) => p.partial) ? (
            <p className={styles.legend}>
              <span className={styles.keyHollow} /> Punto hueco: simulacro parcial, faltan componentes por evaluar.
            </p>
          ) : null}

          {table ? (
            <div className={styles.tableWrap} id={tableId}>
              <table className={styles.table}>
                <caption className="sr-only">Nota estimada por simulacro</caption>
                <thead>
                  <tr>
                    <th scope="col">Simulacro</th>
                    <th scope="col">Fecha</th>
                    <th scope="col">Nota</th>
                    {present.map((id) => (
                      <th key={id} scope="col">
                        {skillMeta(id).label}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {points.map((p) => (
                    <tr key={p.sessionId}>
                      <th scope="row">{p.examTitle}</th>
                      <td>{dateOf(p.finishedAt)}</td>
                      <td>
                        {p.value}
                        {p.partial ? ' (parcial)' : ''}
                      </td>
                      {present.map((id) => (
                        <td key={id}>{p.components[id] ?? '—'}</td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : null}
        </>
      )}
      <p className={styles.note}>Estimación orientativa en la escala 122 a 190. No es una nota oficial.</p>
    </div>
  );
}
