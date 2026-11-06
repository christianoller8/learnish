import { Button, Icon } from '../../../design/index.js';
import { paperLabel } from '../logic.js';
import styles from './PaperDone.module.css';

const COMPONENT_LABEL = { reading: 'Reading', 'use-of-english': 'Use of English', listening: 'Listening', writing: 'Writing', speaking: 'Speaking' };

/**
 * Between papers: confirms the paper was handed in and shows what can already be said about it. The score of
 * Reading and Use of English or Listening is the raw one; the estimated scale comes in the final report (so
 * the exam stays "unknown" until the end, as in the real thing).
 *
 * @param {{ paper: string, result: any, next: string | null, onNext: () => void }} props
 */
export function PaperDone({ paper, result, next, onNext }) {
  const components = Object.entries(result?.components ?? {});
  return (
    <main className={styles.root}>
      <p className={styles.kicker}>
        <Icon name="check-circle" size={20} /> Paper entregado
      </p>
      <h1 className="t-h2" lang="en">
        {paperLabel(paper)}
      </h1>
      {components.length > 0 ? (
        <ul className={styles.rows}>
          {components.map(([id, c]) => (
            <li key={id}>
              <span lang="en">{COMPONENT_LABEL[id] ?? id}</span>
              <b className="num">
                {c.raw} <small>de {c.max}</small>
              </b>
            </li>
          ))}
        </ul>
      ) : (
        <p className="t-lead">{paper === 'writing' || paper === 'speaking' ? 'Lo puntuarás tú mismo en el informe final.' : 'Entregado.'}</p>
      )}
      <p className={styles.note}>La nota estimada de todo el simulacro llega al final, con el informe.</p>
      <div className={styles.actions}>
        <Button variant="primary" size="lg" iconAfter="arrow-right" onClick={onNext}>
          {next ? `Siguiente paper: ${paperLabel(next)}` : 'Ver el informe'}
        </Button>
      </div>
    </main>
  );
}
