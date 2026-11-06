import { forwardRef } from 'react';
import { Icon } from '../../../design/index.js';
import { cx } from '../../../lib/utils/cx.js';
import { kwtStatus } from '../answerState.js';
import { EXAM_INPUT_PROPS } from './Gap.jsx';
import styles from './KwtField.module.css';

/**
 * Key word transformation item (Part 4 and mini-test KWT): original sentence, KEY WORD, and the second
 * sentence with a long field. Live counter: "3 palabras, incluye NEED" / "6 palabras: usa entre 2 y 5" / "falta NEED".
 * After grading it shows the partial mark ("1 de 2") through the feedback panel.
 * @type {import('react').ForwardRefExoticComponent<{ question: { n: number, sentence: string, keyword: string, before: string, after: string }, value: string, result?: any, disabled?: boolean, onChange: (value: string) => void, onEnter?: () => void, onFocus?: () => void } & import('react').RefAttributes<HTMLInputElement>>}
 */
export const KwtField = forwardRef(function KwtField({ question, value, result, disabled, onChange, onEnter, onFocus }, ref) {
  const status = kwtStatus(value, question.keyword);
  const graded = Boolean(result);
  const tone = graded ? (result.correct ? 'ok' : result.partial ? 'missing' : 'many') : status.state;
  const icon = tone === 'ok' ? 'check-circle' : tone === 'empty' ? 'info' : tone === 'missing' ? 'alert' : 'x-circle';
  return (
    <div className={styles.kwt}>
      <p className={styles.sentence} lang="en">
        {question.sentence}
      </p>
      <p className={styles.keyword} lang="en">
        {question.keyword}
      </p>
      <p className={styles.second} lang="en">
        {question.before && <span>{question.before}</span>}
        {graded ? (
          <span className={cx(styles.answer, result.correct ? styles.right : styles.wrong)}>{value || '—'}</span>
        ) : (
          <input
            ref={ref}
            className={styles.input}
            value={value}
            lang="en"
            aria-label={`Tu respuesta a la pregunta ${question.n}`}
            disabled={disabled}
            maxLength={80}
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
        {question.after && <span>{question.after}</span>}
      </p>
      {!graded && (
        <p className={cx(styles.status, styles[`s_${tone}`])} role="status">
          <Icon name={icon} size={16} />
          {status.message}
        </p>
      )}
    </div>
  );
});
