import { Icon } from '../../../design/index.js';
import { cx } from '../../../lib/utils/cx.js';
import { optionLetter } from '../answerState.js';
import styles from './Option.module.css';

/**
 * Answer option row (DESIGN.md §7.4): letter key + English text + state icon. `state`:
 * idle, selected, correct, incorrect, dim (after answering). Once graded it is `aria-disabled`.
 * @param {{ index: number, text: string, state?: 'idle'|'selected'|'correct'|'incorrect'|'dim', disabled?: boolean, onSelect?: (index: number) => void, lang?: string }} props
 */
export function Option({ index, text, state = 'idle', disabled = false, onSelect, lang = 'en' }) {
  const checked = state === 'selected' || state === 'correct' || state === 'incorrect';
  const stateLabel = state === 'correct' ? 'correcta' : state === 'incorrect' ? 'incorrecta' : null;
  return (
    <button
      type="button"
      role="radio"
      aria-checked={checked}
      aria-disabled={disabled || undefined}
      aria-label={`${optionLetter(index)}. ${text}${stateLabel ? `, ${stateLabel}` : ''}`}
      className={cx(styles.option, styles[state])}
      onClick={() => {
        if (!disabled) onSelect?.(index);
      }}
    >
      <span className={styles.key} aria-hidden="true">
        {optionLetter(index)}
      </span>
      <span className={styles.text} lang={lang}>
        {text}
      </span>
      <Icon name={state === 'incorrect' ? 'x' : 'check'} size={22} className={styles.icon} />
    </button>
  );
}

/**
 * Group of options (`role="radiogroup"`).
 * @param {{ label: string, options: string[], value?: number|null, correct?: number|null, graded?: boolean, disabled?: boolean, onSelect?: (index: number) => void, className?: string }} props
 */
export function OptionGroup({ label, options, value, correct, graded = false, disabled = false, onSelect, className }) {
  return (
    <div role="radiogroup" aria-label={label} className={cx(styles.group, className)}>
      {options.map((text, index) => {
        let state = 'idle';
        if (graded) {
          if (index === correct) state = 'correct';
          else if (index === value) state = 'incorrect';
          else state = 'dim';
        } else if (index === value) state = 'selected';
        return <Option key={index} index={index} text={text} state={state} disabled={disabled || graded} onSelect={onSelect} />;
      })}
    </div>
  );
}
