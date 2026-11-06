import { useId } from 'react';
import { cx } from '../../lib/utils/cx.js';
import { formatShortDate } from '../../lib/utils/dates.js';
import { formatNumber } from '../../lib/utils/format.js';
import { heatmapGrid } from './progressUtils.js';
import styles from './Heatmap.module.css';

const ROWS = ['L', '', 'X', '', 'V', '', 'D'];

/**
 * 16-week study calendar. One ink (`--color-data`) from 15 % to 100 %; today has an outline.
 * @param {{ days: { date: string, xp: number }[], today: string }} props
 */
export function Heatmap({ days, today }) {
  const id = useId();
  const grid = heatmapGrid(days, today);
  const studied = days.filter((d) => d.xp > 0).length;
  return (
    <figure className={styles.figure}>
      <div className={styles.scroll}>
        <div className={styles.rows} aria-hidden="true">
          {ROWS.map((r, i) => (
            <span key={i}>{r}</span>
          ))}
        </div>
        <div className={styles.grid} role="img" aria-labelledby={id}>
          {grid.weeks.map((week, w) => (
            <div key={w} className={styles.week}>
              {week.map((cell, r) =>
                cell ? (
                  <span
                    key={r}
                    className={cx(styles.cell, styles[`l${cell.level}`], cell.isToday && styles.today)}
                    title={`${formatShortDate(cell.date)}: ${formatNumber(cell.xp)} XP`}
                    style={{ '--w': w }}
                  />
                ) : (
                  <span key={r} className={styles.pad} />
                ),
              )}
            </div>
          ))}
        </div>
      </div>
      <figcaption id={id} className={styles.caption}>
        Has estudiado {studied} de los últimos {days.length} días.
        <span className={styles.legend} aria-hidden="true">
          Menos
          {[0, 1, 2, 3, 4].map((l) => (
            <i key={l} className={cx(styles.cell, styles[`l${l}`])} />
          ))}
          Más
        </span>
      </figcaption>
    </figure>
  );
}
