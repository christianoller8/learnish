import { Icon } from '../../design/index.js';
import styles from './Transcript.module.css';

/**
 * Transcript of a script (available once the user has answered). Speaker in the interface font, text in
 * the exam font. A native `<details>` keeps it keyboard friendly.
 * @param {{ script: { speaker: string, text: string }[], title?: string, defaultOpen?: boolean }} props
 */
export function Transcript({ script, title = 'Ver transcripción', defaultOpen = false }) {
  return (
    <details className={styles.transcript} open={defaultOpen}>
      <summary>
        <Icon name="text" size={18} />
        {title}
      </summary>
      <div className={styles.lines}>
        {script.map((turn, index) => (
          <p key={index}>
            <b className={styles.speaker}>{turn.speaker}</b>
            <span lang="en">{turn.text}</span>
          </p>
        ))}
      </div>
    </details>
  );
}
