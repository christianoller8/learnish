import { useId, useState } from 'react';
import { Button } from '../../design/ui/Button.jsx';
import { cx } from '../../lib/utils/cx.js';
import { formatShortDate, weekdayLetter } from '../../lib/utils/dates.js';
import { formatNumber, formatPercent } from '../../lib/utils/format.js';
import { barLayout, goalMetSummary } from './dashboardUtils.js';
import { useElementWidth } from './useElementWidth.js';
import styles from './ActivityChart.module.css';

const HEIGHT = 196;

const tipText = (day) => {
  const bits = [`${formatShortDate(day.date)}: ${formatNumber(day.xp)} XP`];
  if (day.firstMax > 0) bits.push(`${formatPercent(day.accuracy * 100)} de acierto`);
  if (day.minutes > 0) bits.push(`${Math.round(day.minutes)} min`);
  return bits.join(', ');
};

/**
 * XP per day as hand-made SVG columns (single series: `--color-data`), with the daily goal as a dashed line,
 * today hatched, a tooltip on hover/focus and a "Ver como tabla" alternative for screen readers.
 * @param {{ days: { date: string, xp: number, accuracy: number, firstMax: number, minutes: number, goalMet: boolean }[], goalXp: number, today: string, title?: string }} props
 */
export function ActivityChart({ days, goalXp, today, title = 'XP por día' }) {
  const [wrapRef, width] = useElementWidth(600);
  const [active, setActive] = useState(null);
  const [table, setTable] = useState(false);
  const uid = useId().replace(/:/g, '');
  const layout = barLayout({ days, width, height: HEIGHT, goalXp, today });
  const summary = goalMetSummary(days.filter((d) => d.date !== today || d.xp > 0));
  const activeBar = active != null ? layout.bars[active] : null;
  const descId = `${uid}-desc`;

  return (
    <div className={styles.wrap}>
      <div className={styles.chartArea} ref={wrapRef} onMouseLeave={() => setActive(null)}>
        <svg className={cx(styles.chart, active != null && styles.hovering)} width={width} height={HEIGHT} viewBox={`0 0 ${width} ${HEIGHT}`} role="img" aria-labelledby={descId}>
          <desc id={descId}>
            {title}: {days.map(tipText).join('. ')}. {summary}
          </desc>
          <defs>
            <pattern id={`${uid}-hatch`} width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
              <rect width="6" height="6" fill="var(--color-data)" opacity=".28" />
              <rect width="3" height="6" fill="var(--color-data)" />
            </pattern>
          </defs>
          {layout.ticks.map((tick) => (
            <g key={tick.value}>
              <line className={tick.value === 0 ? styles.base : styles.grid} x1={layout.plot.x} x2={layout.plot.x + layout.plot.w} y1={tick.y} y2={tick.y} />
            </g>
          ))}
          <line className={styles.goal} x1={layout.plot.x} x2={layout.plot.x + layout.plot.w + 6} y1={layout.goalY} y2={layout.goalY} />
          <text className={styles.goalText} x={layout.plot.x + layout.plot.w + 10} y={layout.goalY - 2}>
            Objetivo
          </text>
          <text className={styles.goalText} x={layout.plot.x + layout.plot.w + 10} y={layout.goalY + 13}>
            {goalXp} XP
          </text>
          {layout.bars.map((bar, i) => (
            <g key={bar.date}>
              <rect
                className={cx(styles.bar, bar.isZero && styles.zero, active === i && styles.active)}
                x={bar.x}
                y={bar.isZero ? layout.baseline - 2 : bar.y}
                width={bar.w}
                height={bar.isZero ? 2 : bar.h}
                rx={bar.isZero ? 1 : 4}
                style={{ '--i': Math.min(i, 14), ...(bar.isToday && !bar.isZero ? { fill: `url(#${uid}-hatch)` } : null) }}
              />
              <text className={cx(styles.axis, bar.isToday && styles.axisToday)} x={bar.x + bar.w / 2} y={HEIGHT - 8} textAnchor="middle">
                {weekdayLetter(bar.date)}
              </text>
              <rect
                className={styles.hit}
                x={layout.plot.x + layout.slot * i}
                y={0}
                width={layout.slot}
                height={HEIGHT - 20}
                tabIndex={0}
                aria-label={tipText(days[i])}
                onMouseEnter={() => setActive(i)}
                onFocus={() => setActive(i)}
                onBlur={() => setActive((cur) => (cur === i ? null : cur))}
              />
            </g>
          ))}
        </svg>
        <div
          className={cx(styles.tip, activeBar && styles.tipOn)}
          style={activeBar ? { left: Math.min(Math.max(activeBar.x + activeBar.w / 2, 90), width - 90), top: Math.max(activeBar.y, 24) } : undefined}
          aria-hidden="true"
        >
          {activeBar ? (
            <>
              <b>{formatShortDate(activeBar.date)}</b>
              <span>{tipText(days[active]).replace(/^[^:]+: /, '')}</span>
            </>
          ) : null}
        </div>
      </div>
      <div className={styles.foot}>
        <p className={styles.note}>{summary}</p>
        <Button size="sm" variant="ghost" icon={table ? 'eye-off' : 'eye'} onClick={() => setTable((v) => !v)} aria-expanded={table}>
          {table ? 'Ocultar tabla' : 'Ver como tabla'}
        </Button>
      </div>
      {table ? (
        <table className={styles.table}>
          <caption className="sr-only">{title}</caption>
          <thead>
            <tr>
              <th scope="col">Día</th>
              <th scope="col">XP</th>
              <th scope="col">Acierto</th>
              <th scope="col">Minutos</th>
            </tr>
          </thead>
          <tbody>
            {days.map((d) => (
              <tr key={d.date}>
                <th scope="row">{formatShortDate(d.date)}</th>
                <td>{formatNumber(d.xp)}</td>
                <td>{d.firstMax > 0 ? formatPercent(d.accuracy * 100) : '—'}</td>
                <td>{d.minutes > 0 ? Math.round(d.minutes) : '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : null}
    </div>
  );
}
