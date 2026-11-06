import { useRef } from 'react';
import { cx } from '../../../lib/utils/cx.js';
import styles from './Navigator.module.css';

const STATE_LABEL = {
  empty: 'sin responder',
  answered: 'respondida',
  correct: 'correcta',
  partial: 'parcial',
  incorrect: 'incorrecta',
};

/**
 * Question navigator (DESIGN.md §7.4): one chip per question. Arrow keys move between chips, Enter selects.
 * Items: `{ key, label, state, flagged?, groupStart? }`.
 * @param {{ items: { key: string, label: string | number, state: keyof typeof STATE_LABEL, flagged?: boolean, groupStart?: boolean }[], current: number, onSelect: (index: number) => void, label?: string, className?: string }} props
 */
export function Navigator({ items, current, onSelect, label = 'Preguntas', className }) {
  const listRef = useRef(null);
  const onKeyDown = (event) => {
    const dx = event.key === 'ArrowRight' || event.key === 'ArrowDown' ? 1 : event.key === 'ArrowLeft' || event.key === 'ArrowUp' ? -1 : 0;
    if (!dx) return;
    event.preventDefault();
    const next = Math.max(0, Math.min(items.length - 1, current + dx));
    onSelect(next);
    listRef.current?.querySelectorAll('button')[next]?.focus();
  };
  return (
    // eslint-disable-next-line jsx-a11y/no-noninteractive-element-interactions -- arrow keys of the chips inside (roving focus)
    <div className={cx(styles.navigator, className)} role="group" aria-label={label} ref={listRef} onKeyDown={onKeyDown}>
      {items.map((item, index) => (
        <button
          key={item.key}
          type="button"
          className={cx(styles.chip, styles[item.state], item.flagged && styles.flagged, item.groupStart && styles.groupStart)}
          aria-current={index === current ? 'step' : undefined}
          aria-label={`Pregunta ${item.label}, ${STATE_LABEL[item.state]}${item.flagged ? ', marcada' : ''}`}
          onClick={() => onSelect(index)}
        >
          {item.label}
        </button>
      ))}
    </div>
  );
}
