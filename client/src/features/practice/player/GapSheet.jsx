import { Button, Sheet } from '../../../design/index.js';
import styles from './GapSheet.module.css';

/**
 * Bottom sheet that answers one gap on phones (R13, DESIGN.md §8.4): the content is the old side panel, the
 * footer moves to the next gap (or closes after the last one). The native dialog puts the focus on the first
 * option and gives it back to the gap that opened it.
 * @param {{ open: boolean, onClose: () => void, title: string, children: import('react').ReactNode, showNext?: boolean, hasNext?: boolean, onNext: () => void }} props
 */
export function GapSheet({ open, onClose, title, children, showNext = true, hasNext = true, onNext }) {
  return (
    <Sheet open={open} onClose={onClose} title={title}>
      <div className={styles.body}>{children}</div>
      {showNext && (
        <div className={styles.foot}>
          <Button variant="primary" size="lg" iconAfter={hasNext ? 'arrow-right' : undefined} onClick={onNext}>
            {hasNext ? 'Siguiente hueco' : 'Cerrar'}
          </Button>
        </div>
      )}
    </Sheet>
  );
}

/**
 * Hands the focus back to a gap once its sheet has closed (the native dialog already does it; this covers
 * the browsers that do not focus a button on tap).
 * @param {number} n  gap number
 */
export function refocusGap(n) {
  window.setTimeout(() => {
    const gap = document.querySelector(`button[data-gap="${n}"]`);
    if (gap && !document.querySelector('dialog[open]') && (document.activeElement === document.body || !document.activeElement)) gap.focus();
  }, 260);
}
