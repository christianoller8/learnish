import { cx } from '../../../lib/utils/cx.js';
import { optionLetter } from '../answerState.js';
import styles from './MatchSelect.module.css';

/**
 * Letter selector for matching questions (Reading Part 7, Listening Part 3): A-E or A-H as a radio group.
 * Picking a letter can highlight its section (`onHover`/`onSelect`). Once graded: right letter green, chosen wrong red.
 * @param {{ label: string, count: number, value?: number|null, correct?: number|null, graded?: boolean, disabled?: boolean, used?: Set<number>, onSelect: (index: number) => void, onPreview?: (index: number|null) => void }} props
 */
export function MatchSelect({ label, count, value, correct, graded = false, disabled = false, used, onSelect, onPreview }) {
  return (
    <div role="radiogroup" aria-label={label} className={styles.match}>
      {Array.from({ length: count }, (_, index) => {
        let state = 'idle';
        if (graded) state = index === correct ? 'correct' : index === value ? 'incorrect' : 'dim';
        else if (index === value) state = 'selected';
        return (
          <button
            key={index}
            type="button"
            role="radio"
            aria-checked={index === value || (graded && index === correct)}
            aria-disabled={disabled || graded || undefined}
            className={cx(styles.letter, styles[state], used?.has(index) && index !== value && styles.used)}
            onClick={() => {
              if (!disabled && !graded) onSelect(index);
            }}
            onMouseEnter={() => onPreview?.(index)}
            onMouseLeave={() => onPreview?.(null)}
            onFocus={() => onPreview?.(index)}
            onBlur={() => onPreview?.(null)}
          >
            {optionLetter(index)}
          </button>
        );
      })}
    </div>
  );
}
