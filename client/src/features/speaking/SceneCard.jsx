import { Icon, layoutScene } from '../../design/index.js';
import { cx } from '../../lib/utils/cx.js';
import styles from './SceneCard.module.css';

/**
 * Speaking Part 2 scene (DESIGN.md §5.5): there are no photos, so the keywords of the scene are composed into
 * a 4:3 plate of pictograms. The description is visible and is the text alternative of the plate.
 * @param {{ scene: { caption: string, description: string, keywords: string[] }, letter: 'A'|'B' }} props
 */
export function SceneCard({ scene, letter }) {
  const { night, slots } = layoutScene(scene.keywords);
  return (
    <figure className={styles.scene}>
      <div className={cx(styles.plate, night && styles.night)} role="img" aria-label={`Escena ${letter}: ${scene.description}`}>
        <span className={styles.letter} aria-hidden="true">
          {letter}
        </span>
        {slots.map(({ slot, icon, size, keyword }) => (
          <span key={keyword} className={cx(styles.slot, styles[slot])}>
            <Icon name={icon} size={/** @type {any} */ (size)} className={styles.icon} />
          </span>
        ))}
      </div>
      <figcaption>
        <h3 className={styles.caption} lang="en">
          {scene.caption}
        </h3>
        <p className={styles.description} lang="en">
          {scene.description}
        </p>
      </figcaption>
    </figure>
  );
}
