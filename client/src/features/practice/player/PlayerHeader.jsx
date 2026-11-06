import { Button } from '../../../design/index.js';
import styles from './PlayerHeader.module.css';

/**
 * Sticky header of the focus layout (players, review, exam): exit button, breadcrumbs, title,
 * navigator in the middle and a free slot on the right (XP chip, timer, mark).
 * @param {{ onExit: () => void, crumbs: string, title: string, titleLang?: string, navigator?: import('react').ReactNode, right?: import('react').ReactNode, exitLabel?: string }} props
 */
export function PlayerHeader({ onExit, crumbs, title, titleLang, navigator, right, exitLabel = 'Salir' }) {
  return (
    <header className={styles.head}>
      <Button variant="ghost" icon="x" label={exitLabel} onClick={onExit} />
      <div className={styles.title}>
        <span className={styles.crumbs}>{crumbs}</span>
        <b lang={titleLang}>{title}</b>
      </div>
      {navigator && <div className={styles.navigator}>{navigator}</div>}
      {right && <div className={styles.right}>{right}</div>}
    </header>
  );
}
