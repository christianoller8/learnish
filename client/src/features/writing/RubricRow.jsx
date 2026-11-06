import { cx } from '../../lib/utils/cx.js';
import { bandText } from './rubric.js';
import styles from './RubricRow.module.css';

/**
 * Self-assessment row (DESIGN.md §7.4 RubricRow): criterion name, guiding question and a 0-5 scale. It is
 * a radio group with roving focus (the first score is the tab stop until one is chosen; arrows move and
 * choose). The descriptor of the chosen band appears below and is announced politely.
 * @param {{ criterion: import('./rubric.js').Criterion, value?: number|null, onChange: (value: number) => void, disabled?: boolean, invalid?: boolean, max?: number }} props
 */
export function RubricRow({ criterion, value, onChange, disabled = false, invalid = false, max = 5 }) {
  const chosen = Number.isInteger(value);
  const scores = Array.from({ length: max + 1 }, (_, n) => n);
  const onKeyDown = (event) => {
    if (disabled) return;
    const current = chosen ? value : -1;
    let next = null;
    if (event.key === 'ArrowRight' || event.key === 'ArrowUp') next = Math.min(max, current + 1);
    if (event.key === 'ArrowLeft' || event.key === 'ArrowDown') next = Math.max(0, current - 1);
    if (next == null) return;
    event.preventDefault();
    onChange(next);
    event.currentTarget.querySelectorAll('button')[next]?.focus();
  };
  return (
    <div className={cx(styles.row, invalid && !chosen && styles.invalid, disabled && styles.disabled)}>
      <div className={styles.text}>
        <h3 className={styles.name} lang="en">
          {criterion.name}
        </h3>
        <p className={styles.question}>{criterion.question}</p>
      </div>
      {/* eslint-disable-next-line jsx-a11y/interactive-supports-focus -- the radios inside are the tab stops (roving tabindex) */}
      <div role="radiogroup" aria-label={`Puntuación de ${criterion.name}`} className={styles.scale} onKeyDown={onKeyDown}>
        {scores.map((n) => (
          <button
            key={n}
            type="button"
            role="radio"
            aria-checked={chosen && value === n}
            aria-disabled={disabled || undefined}
            tabIndex={chosen ? (value === n ? 0 : -1) : n === 0 ? 0 : -1}
            className={cx(styles.score, chosen && value === n && styles.on)}
            onClick={() => !disabled && onChange(n)}
          >
            {n}
          </button>
        ))}
      </div>
      <p className={styles.band} aria-live="polite">
        {chosen ? bandText(criterion, value) : invalid ? 'Puntúa este criterio.' : 'Elige una banda de 0 a 5 para ver su descripción.'}
      </p>
    </div>
  );
}
