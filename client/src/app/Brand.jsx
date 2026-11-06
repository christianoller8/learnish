import { Link } from 'wouter';
import styles from './Brand.module.css';

/**
 * The brand mark: a die-cut gold-foil sticker with "B2", tilted -6 degrees (DESIGN.md §1.3).
 * @param {{ size?: number, className?: string }} props
 */
export function Mark({ size = 30, className = '' }) {
  return (
    <span className={`${styles.mark} ${className}`} style={{ '--size': `${size}px` }} aria-hidden="true">
      <span>B2</span>
    </span>
  );
}

/**
 * Mark + `learnish` wordmark (lowercase, Archivo 75 %, 800). With `compact` only the mark is visible.
 * @param {{ to?: string, compact?: boolean, onShell?: boolean }} props
 */
export function Wordmark({ to = '/', compact = false, onShell = false }) {
  return (
    <Link href={to} className={`${styles.wordmark} ${onShell ? styles.onShell : ''}`} aria-label="Learnish, ir a Inicio">
      <Mark />
      <b className={compact ? 'sr-only' : undefined}>learnish</b>
    </Link>
  );
}
