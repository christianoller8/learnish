import { forwardRef } from 'react';
import { Pill } from '../../design/ui/Tags.jsx';
import { cx } from '../../lib/utils/cx.js';
import styles from './Flashcard.module.css';

/**
 * Vocabulary card (DESIGN.md §7.4): 320 x 216, raised, flips on `rotateY` (400 ms) or cross-fades with reduced
 * motion. Front: the prompt in Literata. Back: the answer, the Spanish meaning and an example.
 * The element is a focusable "button" so Space and Enter flip it from the keyboard.
 *
 * @param {{ card: { id: string, front: string, back: string, meaningEs: string, example: string, family?: string[], notesEs?: string },
 *   flipped: boolean, onFlip: () => void, isNew?: boolean, deckLabel?: string, enterKey?: string|number }} props
 */
export const Flashcard = forwardRef(function Flashcard({ card, flipped, onFlip, isNew, deckLabel }, ref) {
  const onKeyDown = (event) => {
    if (event.key === ' ' || event.key === 'Enter') {
      event.preventDefault();
      onFlip();
    }
  };
  return (
    <div
      ref={ref}
      className={cx(styles.card, flipped && styles.flipped)}
      role="button"
      tabIndex={0}
      aria-pressed={flipped}
      aria-label={flipped ? 'Tarjeta girada. Pulsa para volver a ver la pregunta.' : `Tarjeta: ${card.front}. Pulsa para ver la respuesta.`}
      onClick={onFlip}
      onKeyDown={onKeyDown}
    >
      <div className={styles.inner}>
        <div className={cx(styles.face, styles.front)} aria-hidden={flipped}>
          <div className={styles.tags}>
            {isNew ? <Pill kind="new">Nueva</Pill> : null}
            {deckLabel ? <span className={styles.deck}>{deckLabel}</span> : null}
          </div>
          <p className={cx('t-en-word', styles.word)} lang="en">
            {card.front}
          </p>
          <p className={styles.hint}>Espacio para girar</p>
        </div>
        <div className={cx(styles.face, styles.back)} aria-hidden={!flipped}>
          <p className={cx(styles.answer)} lang="en">
            {card.back}
          </p>
          <p className={styles.meaning}>{card.meaningEs}</p>
          {card.example ? (
            <p className={cx('t-en-example', styles.example)} lang="en">
              {card.example}
            </p>
          ) : null}
          {card.family?.length ? (
            <p className={styles.note} lang="en">
              {card.family.join(' · ')}
            </p>
          ) : null}
          {card.notesEs ? <p className={styles.note}>{card.notesEs}</p> : null}
        </div>
      </div>
    </div>
  );
});
