import { useEffect, useRef } from 'react';
import { Icon } from '../../design/index.js';
import { chunkText } from '../../lib/speech/tts.js';
import { cx } from '../../lib/utils/cx.js';
import { useReduced } from '../practice/useReduced.js';
import styles from './Transcript.module.css';

/**
 * Transcript of a script (available once the user has answered). Speaker in the interface font, text in
 * the exam font. A native `<details>` keeps it keyboard friendly. Each turn is drawn as the fragments the audio is
 * read in; `active` (`{ turnIndex, chunkIndex }`) marks the one that sounds with `aria-current` and a ground,
 * and brings it into view (instantly with reduced motion).
 * @param {{ script: { speaker: string, text: string }[], title?: string, defaultOpen?: boolean, active?: { turnIndex: number, chunkIndex: number } | null }} props
 */
export function Transcript({ script, title = 'Ver transcripción', defaultOpen = false, active = null }) {
  const activeRef = useRef(null);
  const reduced = useReduced();
  useEffect(() => {
    activeRef.current?.scrollIntoView?.({ block: 'nearest', behavior: reduced ? 'auto' : 'smooth' });
  }, [active?.turnIndex, active?.chunkIndex, reduced]);

  return (
    <details className={styles.transcript} open={defaultOpen}>
      <summary>
        <Icon name="text" size={18} />
        {title}
      </summary>
      <div className={styles.lines}>
        {script.map((turn, turnIndex) => (
          <p key={turnIndex}>
            <b className={styles.speaker}>{turn.speaker}</b>
            <span lang="en">
              {chunkText(turn.text).map((chunk, chunkIndex) => {
                const on = active?.turnIndex === turnIndex && active?.chunkIndex === chunkIndex;
                return (
                  <span key={chunkIndex} ref={on ? activeRef : undefined} className={cx(styles.chunk, on && styles.active)} aria-current={on ? 'true' : undefined}>
                    {chunkIndex > 0 ? ' ' : ''}
                    {chunk}
                  </span>
                );
              })}
            </span>
          </p>
        ))}
      </div>
    </details>
  );
}
