import { dayKey, formatShortDate } from '../../lib/utils/dates.js';
import { SCALE_MAX, SCALE_MIN, cambridgeBand, scalePosition } from './progressUtils.js';
import styles from './MockScale.module.css';

const BANDS = [
  { from: 122, to: 140, label: 'A2' },
  { from: 140, to: 160, label: 'B1' },
  { from: 160, to: 180, label: 'B2' },
  { from: 180, to: 190, label: 'C1' },
];

/**
 * Estimated overall score of each mock exam on the 122 to 190 Cambridge scale, one marker per attempt,
 * with the pass line at 160. Always labelled as an estimate.
 * @param {{ mocks: { sessionId: number, examId: string, finishedAt: number, overall: number|null }[] }} props
 */
export function MockScale({ mocks }) {
  const rows = mocks.filter((m) => m.overall != null);
  return (
    <div className={styles.wrap}>
      <div className={styles.axis} aria-hidden="true">
        <div className={styles.bands}>
          {BANDS.map((b) => (
            <span key={b.label} style={{ flexGrow: b.to - b.from }} className={styles.band}>
              {b.label}
            </span>
          ))}
        </div>
        <span className={styles.pass} style={{ left: `${scalePosition(160) * 100}%` }}>
          <i>160</i>
        </span>
      </div>
      <ol className={styles.list}>
        {rows.map((m, i) => (
          <li key={m.sessionId} className={styles.row} style={{ '--i': i }}>
            <span className={styles.when}>
              {formatShortDate(dayKey(new Date(m.finishedAt)))}
              <small>{m.examId}</small>
            </span>
            <span className={styles.track} aria-hidden="true">
              <span className={styles.marker} style={{ left: `${scalePosition(m.overall) * 100}%` }} />
            </span>
            <span className={styles.score}>
              <b className="t-num">{m.overall}</b>
              <small>{cambridgeBand(m.overall)}</small>
            </span>
          </li>
        ))}
      </ol>
      <p className={styles.note}>
        Estimación orientativa en la escala {SCALE_MIN} a {SCALE_MAX}. No es una nota oficial.
      </p>
    </div>
  );
}
