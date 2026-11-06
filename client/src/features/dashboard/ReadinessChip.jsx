import { Link } from 'wouter';
import { Icon } from '../../design/icons/Icon.jsx';
import { cx } from '../../lib/utils/cx.js';
import { readinessChip, readinessView } from '../progress/charts.js';
import { useReadiness } from '../progress/queries.js';
import styles from './ReadinessChip.module.css';

/**
 * "¿Llegas al B2? Estás cerca: 156 de 160", linking to Progreso. Quiet while loading or on error: Inicio must not
 * show an error banner for a secondary hint.
 */
export function ReadinessChip() {
  const query = useReadiness();
  const r = query.data;
  if (!r) return null;
  const view = readinessView(r);
  const { title, text } = readinessChip(r);
  return (
    <Link href="/progress" className={cx(styles.chip, styles[view.tone])} aria-label={`${title} ${text}. Estimación orientativa. Ver el detalle en Progreso.`}>
      <span className={styles.icon}>
        <Icon name={view.icon} size={18} />
      </span>
      <span className={styles.body}>
        <b>{title}</b>
        <span>{text}</span>
      </span>
      <Icon name="arrow-right" size={16} className={styles.arrow} />
    </Link>
  );
}
