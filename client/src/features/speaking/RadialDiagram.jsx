import styles from './RadialDiagram.module.css';

/** Positions (percent of the diagram) of up to five prompts around the centre, clockwise from the top. */
const SPOTS = [
  { x: 50, y: 6 },
  { x: 90, y: 34 },
  { x: 76, y: 90 },
  { x: 24, y: 90 },
  { x: 10, y: 34 },
];

/**
 * Speaking Part 3 diagram (DESIGN.md §8.4e): the central question in the middle and the prompts around it,
 * joined by thin lines. On narrow screens it becomes a list. `partner` lines are shown as the imaginary
 * partner's speech bubbles.
 * @param {{ question: string, prompts: string[], partnerLines?: string[] }} props
 */
export function RadialDiagram({ question, prompts, partnerLines = [] }) {
  return (
    <div className={styles.wrap}>
      <div className={styles.diagram} role="group" aria-label="Pregunta central e ideas">
        <svg className={styles.lines} viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
          {prompts.slice(0, SPOTS.length).map((_, index) => (
            <line key={index} x1="50" y1="50" x2={SPOTS[index].x} y2={SPOTS[index].y} />
          ))}
        </svg>
        <p className={styles.center} lang="en">
          {question}
        </p>
        {prompts.slice(0, SPOTS.length).map((prompt, index) => (
          <span key={prompt} className={styles.prompt} style={{ left: `${SPOTS[index].x}%`, top: `${SPOTS[index].y}%` }} lang="en">
            {prompt}
          </span>
        ))}
      </div>
      <ul className={styles.list} lang="en">
        {prompts.map((prompt) => (
          <li key={prompt}>{prompt}</li>
        ))}
      </ul>
      {partnerLines.length > 0 && (
        <div className={styles.partner}>
          <h3 className="t-h4">Tu compañero podría decir</h3>
          {partnerLines.map((line) => (
            <p key={line} className={styles.bubble} lang="en">
              {line}
            </p>
          ))}
        </div>
      )}
    </div>
  );
}
