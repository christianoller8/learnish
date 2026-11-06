import { useId, useState } from 'react';
import { Button } from '../../design/ui/Button.jsx';
import { cx } from '../../lib/utils/cx.js';
import { formatShortDate } from '../../lib/utils/dates.js';
import { formatPercent } from '../../lib/utils/format.js';
import { useElementWidth } from '../dashboard/useElementWidth.js';
import { lineSegments, segmentPath } from './progressUtils.js';
import styles from './AccuracyLine.module.css';

const HEIGHT = 220;

/**
 * Daily first-attempt accuracy as one line in `--color-data` (single series), with 0/50/100 % gridlines,
 * points on days with answers, a tooltip and a table alternative.
 * @param {{ days: { date: string, accuracy: number, firstMax: number, firstScore: number }[] }} props
 */
export function AccuracyLine({ days }) {
  const [wrapRef, width] = useElementWidth(640);
  const [active, setActive] = useState(null);
  const [table, setTable] = useState(false);
  const uid = useId().replace(/:/g, '');
  const geo = lineSegments({ days, width, height: HEIGHT });
  const withData = geo.points.filter((p) => p.hasData);
  const activePoint = active != null ? geo.points[active] : null;
  const labelEvery = Math.max(1, Math.ceil(days.length / Math.max(2, Math.floor(width / 80))));

  return (
    <div className={styles.wrap}>
      <div className={styles.area} ref={wrapRef} onMouseLeave={() => setActive(null)}>
        <svg width={width} height={HEIGHT} viewBox={`0 0 ${width} ${HEIGHT}`} role="img" aria-labelledby={`${uid}-d`} className={styles.chart}>
          <desc id={`${uid}-d`}>
            Acierto diario en el primer intento: {withData.length ? withData.map((p) => `${formatShortDate(p.date)} ${formatPercent(p.accuracy * 100)}`).join(', ') : 'sin datos'}.
          </desc>
          {geo.yTicks.map((t) => (
            <g key={t.value}>
              <line className={t.value === 0 ? styles.base : styles.grid} x1={geo.plot.x} x2={geo.plot.x + geo.plot.w} y1={t.y} y2={t.y} />
              <text className={styles.axis} x={geo.plot.x - 8} y={t.y + 4} textAnchor="end">
                {t.value} %
              </text>
            </g>
          ))}
          {geo.segments.map((segment, i) => (
            <path key={i} className={styles.line} d={segmentPath(segment)} pathLength="1" />
          ))}
          {geo.points.map((p, i) =>
            p.hasData ? <circle key={p.date} className={cx(styles.dot, active === i && styles.dotActive)} cx={p.x} cy={p.y} r={active === i ? 5 : 3.5} /> : null,
          )}
          {geo.points.map((p, i) =>
            i % labelEvery === 0 ? (
              <text key={`l${p.date}`} className={styles.axis} x={p.x} y={HEIGHT - 8} textAnchor="middle">
                {formatShortDate(p.date).replace(/^\p{L}+,\s/u, '')}
              </text>
            ) : null,
          )}
          {geo.points.map((p, i) => {
            const slot = geo.plot.w / Math.max(1, days.length - 1);
            return p.hasData ? (
              <rect
                key={`h${p.date}`}
                className={styles.hit}
                x={p.x - slot / 2}
                y={0}
                width={slot}
                height={HEIGHT - 20}
                tabIndex={0}
                aria-label={`${formatShortDate(p.date)}: ${formatPercent(p.accuracy * 100)} de acierto`}
                onMouseEnter={() => setActive(i)}
                onFocus={() => setActive(i)}
                onBlur={() => setActive((cur) => (cur === i ? null : cur))}
              />
            ) : null;
          })}
        </svg>
        <div
          className={cx(styles.tip, activePoint && styles.tipOn)}
          style={activePoint ? { left: Math.min(Math.max(activePoint.x, 70), width - 70), top: activePoint.y } : undefined}
          aria-hidden="true"
        >
          {activePoint ? (
            <>
              <b>{formatShortDate(activePoint.date)}</b>
              <span>{formatPercent(activePoint.accuracy * 100)} de acierto</span>
            </>
          ) : null}
        </div>
      </div>
      <div className={styles.foot}>
        <Button size="sm" variant="ghost" icon={table ? 'eye-off' : 'eye'} aria-expanded={table} onClick={() => setTable((v) => !v)}>
          {table ? 'Ocultar tabla' : 'Ver como tabla'}
        </Button>
      </div>
      {table ? (
        <table className={styles.table}>
          <caption className="sr-only">Acierto diario</caption>
          <thead>
            <tr>
              <th scope="col">Día</th>
              <th scope="col">Acierto</th>
              <th scope="col">Respuestas</th>
            </tr>
          </thead>
          <tbody>
            {withData.map((p) => {
              const d = days.find((x) => x.date === p.date);
              return (
                <tr key={p.date}>
                  <th scope="row">{formatShortDate(p.date)}</th>
                  <td>{formatPercent(p.accuracy * 100)}</td>
                  <td>{d.firstMax}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      ) : null}
    </div>
  );
}
