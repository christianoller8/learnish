import { forwardRef } from 'react';
import { cx } from '../../../lib/utils/cx.js';
import styles from './Gap.module.css';

/** Answer-field attributes: the exam has no spell checker (ARCHITECTURE §8.13). */
export const EXAM_INPUT_PROPS = { spellCheck: false, autoComplete: 'off', autoCapitalize: 'off', autoCorrect: 'off' };

function gapState(result, current) {
  if (result) return result.correct ? 'correct' : result.partial ? 'partial' : 'incorrect';
  return current ? 'current' : 'idle';
}

/**
 * Inline written gap: number disc + `<input>`; for word formation, the root word follows the field.
 * Graded: the right word turns green; a wrong one shows struck through with the fix next to it.
 * Once graded, `onOpen` turns the gap into a button (on phones it opens the sheet with its feedback).
 * @type {import('react').ForwardRefExoticComponent<{ n: number, value: string, result?: any, current?: boolean, stem?: string, disabled?: boolean, onChange: (value: string) => void, onFocus?: () => void, onEnter?: () => void, onOpen?: () => void } & import('react').RefAttributes<HTMLInputElement>>}
 */
export const GapInput = forwardRef(function GapInput({ n, value, result, current, stem, disabled, onChange, onFocus, onEnter, onOpen }, ref) {
  const state = gapState(result, current);
  const fix = result && !result.correct ? result.correctAnswer?.text : null;
  const openable = Boolean(result && onOpen);
  const Wrapper = openable ? 'button' : 'span';
  return (
    <Wrapper
      className={cx(styles.gap, openable && styles.gapButton, styles[state])}
      data-gap={n}
      {...(openable ? { type: 'button', onClick: onOpen, 'aria-label': `Hueco ${n}: ver la explicación` } : {})}
    >
      <span className={styles.n} aria-hidden="true">
        {n}
      </span>
      {result ? (
        <span className={styles.word} lang="en">
          {result.correct ? (
            value
          ) : (
            <>
              {value ? <s>{value}</s> : <span className="sr-only">vacío</span>} <span className={styles.fix}>{fix}</span>
            </>
          )}
        </span>
      ) : (
        <input
          ref={ref}
          className={styles.input}
          lang="en"
          value={value}
          aria-label={`Hueco ${n}`}
          disabled={disabled}
          maxLength={40}
          size={Math.max(8, Math.min(14, value.length + 2))}
          onChange={(event) => onChange(event.target.value)}
          onFocus={onFocus}
          onKeyDown={(event) => {
            if (event.key === 'Enter') {
              event.preventDefault();
              onEnter?.();
            }
          }}
          {...EXAM_INPUT_PROPS}
        />
      )}
      {stem && (
        <span className={styles.stem} lang="en">
          {stem}
        </span>
      )}
    </Wrapper>
  );
});

/**
 * Inline multiple-choice gap (Part 1): shows the chosen option; a click makes it the current question.
 * @param {{ n: number, text?: string, result?: any, current?: boolean, onClick: () => void }} props
 */
export function GapChoice({ n, text, result, current, onClick }) {
  const state = gapState(result, current);
  return (
    <button type="button" className={cx(styles.gap, styles.gapButton, styles[state])} data-gap={n} onClick={onClick} aria-label={`Hueco ${n}${text ? `: ${text}` : ', vacío'}`}>
      <span className={styles.n} aria-hidden="true">
        {n}
      </span>
      <span className={styles.word} lang="en">
        {text ?? ''}
      </span>
    </button>
  );
}

/**
 * Gap of the example (`{{0}}`): shown filled and not interactive.
 * @param {{ text: string }} props
 */
export function ExampleGap({ text }) {
  return (
    <span className={cx(styles.gap, styles.example)}>
      <span className={styles.n} aria-hidden="true">
        0
      </span>
      <span className={styles.word} lang="en">
        {text}
      </span>
      <span className="sr-only"> (ejemplo)</span>
    </span>
  );
}
