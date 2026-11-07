import { useId } from 'react';
import { Link } from 'wouter';
import { dayKey, formatShortDate } from '../../lib/utils/dates.js';
import { historySummary } from './history.js';
import styles from './ScoreTimeline.module.css';

const W = 640;
const H = 260;
const M = { l: 40, r: 20, t: 20, b: 44 };
const TICKS = [0, 5, 10, 15, 20];

const dateOf = (ts) => formatShortDate(dayKey(new Date(ts)));

/** Marker of a series: circle for the self-assessment, diamond for the AI (shape, not only color, tells them apart). */
function Marker({ shape, x, y, label }) {
  if (shape === 'diamond') {
    return (
      <path d={`M${x} ${y - 6.5} L${x + 6.5} ${y} L${x} ${y + 6.5} L${x - 6.5} ${y} Z`} className={styles.markerAi}>
        <title>{label}</title>
      </path>
    );
  }
  return (
    <circle cx={x} cy={y} r={5.5} className={styles.markerSelf}>
      <title>{label}</title>
    </circle>
  );
}

/**
 * Score evolution of one Writing task (R6): self-assessment (solid, circles) and AI score (dashed, diamonds),
 * both 0-20 on the same axis, one point per submission. An accessible name summarizes the trend; "Ver como tabla"
 * swaps the chart for the same numbers as a table with a link to every submission.
 * @param {{ points: import('./history.js').HistoryPoint[], asTable?: boolean }} props
 */
export function ScoreTimeline({ points, asTable = false }) {
  const titleId = useId();
  const n = points.length;
  const hasAi = points.some((p) => p.ai != null);
  const summary = historySummary(points);

  if (asTable) {
    return (
      <table className={styles.table}>
        <caption className="sr-only">Notas por entrega</caption>
        <thead>
          <tr>
            <th scope="col">Entrega</th>
            <th scope="col">Palabras</th>
            <th scope="col">Autoevaluación</th>
            <th scope="col">Nota de la IA</th>
          </tr>
        </thead>
        <tbody>
          {points.map((p, index) => (
            <tr key={p.id}>
              <th scope="row">
                <Link href={`/writing/submission/${p.id}`}>
                  {index + 1}. {dateOf(p.submittedAt)}
                </Link>
              </th>
              <td className="num">{p.wordCount}</td>
              <td className="num">{p.self ?? '—'}</td>
              <td className="num">{p.ai ?? '—'}</td>
            </tr>
          ))}
        </tbody>
      </table>
    );
  }

  const x = (i) => (n === 1 ? M.l + (W - M.l - M.r) / 2 : M.l + (i * (W - M.l - M.r)) / (n - 1));
  const y = (v) => M.t + (1 - v / 20) * (H - M.t - M.b);
  const line = (key) =>
    points
      .map((p, i) => (p[key] == null ? null : `${x(i)},${y(p[key])}`))
      .filter(Boolean)
      .join(' ');
  const showLabels = n <= 8;

  return (
    <figure className={styles.figure}>
      <svg viewBox={`0 0 ${W} ${H}`} className={styles.svg} role="img" aria-labelledby={titleId}>
        <title id={titleId}>{`Evolución de la nota de 0 a 20. ${summary}`}</title>
        {TICKS.map((t) => (
          <g key={t}>
            <line x1={M.l} x2={W - M.r} y1={y(t)} y2={y(t)} className={t === 0 ? styles.axis : styles.grid} />
            <text x={M.l - 8} y={y(t) + 4} textAnchor="end" className={styles.tick}>
              {t}
            </text>
          </g>
        ))}
        {points.map((p, i) => (
          <text key={p.id} x={x(i)} y={H - 18} textAnchor="middle" className={styles.tick}>
            {n <= 6 || i === 0 || i === n - 1 ? dateOf(p.submittedAt) : ''}
          </text>
        ))}
        {hasAi && <polyline points={line('ai')} className={styles.lineAi} />}
        <polyline points={line('self')} className={styles.lineSelf} />
        {points.map((p, i) => (
          <g key={p.id}>
            {p.ai != null && (
              <>
                <Marker shape="diamond" x={x(i)} y={y(p.ai)} label={`Nota de la IA: ${p.ai} de 20 (${dateOf(p.submittedAt)})`} />
                {showLabels && (
                  <text x={x(i)} y={y(p.ai) + (p.self != null && p.self >= p.ai ? 20 : -11)} textAnchor="middle" className={styles.valueAi}>
                    {p.ai}
                  </text>
                )}
              </>
            )}
            {p.self != null && (
              <>
                <Marker shape="circle" x={x(i)} y={y(p.self)} label={`Autoevaluación: ${p.self} de 20 (${dateOf(p.submittedAt)})`} />
                {showLabels && (
                  <text x={x(i)} y={y(p.self) + (p.ai != null && p.ai > p.self ? 20 : -11)} textAnchor="middle" className={styles.valueSelf}>
                    {p.self}
                  </text>
                )}
              </>
            )}
          </g>
        ))}
      </svg>
      <figcaption className={styles.legend}>
        <span className={styles.key}>
          <svg width="30" height="12" viewBox="0 0 30 12" aria-hidden="true">
            <line x1="0" x2="30" y1="6" y2="6" className={styles.lineSelf} />
            <circle cx="15" cy="6" r="4.5" className={styles.markerSelf} />
          </svg>
          Autoevaluación
        </span>
        {hasAi && (
          <span className={styles.key}>
            <svg width="30" height="12" viewBox="0 0 30 12" aria-hidden="true">
              <line x1="0" x2="30" y1="6" y2="6" className={styles.lineAi} />
              <path d="M15 1.5 L19.5 6 L15 10.5 L10.5 6 Z" className={styles.markerAi} />
            </svg>
            Nota de la IA
          </span>
        )}
      </figcaption>
    </figure>
  );
}
