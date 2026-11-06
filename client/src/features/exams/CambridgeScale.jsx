import { Shape } from '../../design/index.js';
import { skillMeta, skillVar } from '../../design/index.js';
import { cx } from '../../lib/utils/cx.js';
import { gradeLabel, scaleBandPosition } from './logic.js';
import styles from './CambridgeScale.module.css';

/** Bands of the Cambridge English Scale for B2 First, left to right (ARCHITECTURE §6.10). */
const BANDS = [
  { from: 80, to: 140, label: 'Sin certificado', hatched: true },
  { from: 140, to: 160, label: 'Nivel B1', level: 1 },
  { from: 160, to: 173, label: 'B2 grado C', level: 2 },
  { from: 173, to: 180, label: 'B2 grado B', level: 3 },
  { from: 180, to: 190, label: 'C1 grado A', level: 4 },
];

/**
 * Cambridge scale (DESIGN.md §7.2 CambridgeScale): the global score in display type over a triangle, the band
 * bar 122-190 with the pass line at 160 and one lane per component with its shape and score. Every score is an
 * estimate and says so; with missing components the global is partial (outlined triangle and "parcial");
 * under 122 it reads "< 122 (no se informa)".
 *
 * @param {{ overall: { scale: number|null, partialScale: number|null, partial: boolean, grade: string|null, cefr: string|null },
 *   components: { id: string, raw: number, max: number, scale: number|null, label: string }[] }} props
 */
export function CambridgeScale({ overall, components }) {
  const shown = overall.scale ?? overall.partialScale;
  const partial = overall.scale == null;
  const under = shown != null && shown < 122;
  const grade = shown != null ? gradeLabel({ grade: overall.grade, cefr: overall.cefr, scale: shown }) : '';
  const position = shown != null ? scaleBandPosition(shown) : null;

  return (
    <section className={styles.scale} aria-labelledby="scale-title">
      <h2 id="scale-title" className="sr-only">
        Nota estimada
      </h2>
      <div className={styles.top}>
        <p className={styles.score}>
          {shown == null ? (
            <span className={styles.none}>—</span>
          ) : under ? (
            <span className={cx('t-display', styles.under)}>&lt; 122</span>
          ) : (
            <b className="t-display num">{shown}</b>
          )}
          <span className={styles.estimate}>Estimación{partial && shown != null ? ' · parcial' : ''}</span>
        </p>
        <p className={styles.grade}>{under ? '(no se informa)' : grade}</p>
      </div>
      {partial && <p className={styles.partialNote}>Faltan notas por autoevaluar: la nota global se completa cuando estén las cinco.</p>}

      <div className={styles.bar} role="img" aria-label={shown == null ? 'Escala sin nota todavía' : `Escala de 80 a 190: tu nota estimada es ${under ? 'menor de 122' : shown}`}>
        {BANDS.map((band) => (
          <span key={band.label} className={cx(styles.band, band.hatched && styles.hatched, band.level && styles[`level${band.level}`])} style={{ flexGrow: band.to - band.from }}>
            <small>{band.label}</small>
          </span>
        ))}
        <span className={styles.pass} style={{ left: `${scaleBandPosition(160)}%` }}>
          <small>160</small>
        </span>
        {position != null && (
          <span className={cx(styles.marker, partial && styles.markerPartial)} style={{ left: `${position}%` }} aria-hidden="true" />
        )}
      </div>

      <ul className={styles.lanes}>
        {components.map((c) => (
          <li key={c.id}>
            <span className={styles.laneName}>
              <span style={{ color: skillVar(c.id) }}>
                <Shape shape={skillMeta(c.id).shape} size={14} />
              </span>
              <span lang="en">{c.label}</span>
            </span>
            <span className={styles.lane} aria-hidden="true">
              {c.scale != null && <i style={{ left: `${scaleBandPosition(c.scale)}%`, background: skillVar(c.id) }} />}
            </span>
            <b className="num">{c.scale != null ? (c.scale < 122 ? '< 122' : c.scale) : '—'}</b>
          </li>
        ))}
      </ul>
    </section>
  );
}
