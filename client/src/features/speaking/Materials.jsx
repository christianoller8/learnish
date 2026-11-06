import { RadialDiagram } from './RadialDiagram.jsx';
import { SceneCard } from './SceneCard.jsx';
import styles from './SpeakingTaskPage.module.css';

/**
 * What stays on screen during the phases of a Speaking part: the two scenes of Part 2 or the diagram of Part 3.
 * Parts 1 and 4 only have questions.
 * @param {{ task: any }} props
 */
export function Materials({ task }) {
  if (task.type === 'speaking.p2') {
    return (
      <div className={styles.scenes}>
        {task.scenes.map((scene, index) => (
          <SceneCard key={scene.caption} scene={scene} letter={index === 0 ? 'A' : 'B'} />
        ))}
      </div>
    );
  }
  if (task.type === 'speaking.p3') return <RadialDiagram question={task.centralQuestion} prompts={task.prompts} partnerLines={task.partnerLines} />;
  return null;
}
