import { Button } from '../design/ui/Button.jsx';
import { Dialog } from '../design/ui/Dialog.jsx';
import { Kbd } from '../design/ui/Tags.jsx';
import { SHORTCUTS } from './nav.js';
import styles from './ShortcutsDialog.module.css';

/** Keyboard shortcut reference (open it with `?`). Single-letter shortcuts never act inside text fields. */
export function ShortcutsDialog({ open, onClose }) {
  const scopes = [...new Set(SHORTCUTS.map((s) => s.scope))];
  return (
    <Dialog open={open} onClose={onClose} labelledBy="shortcuts-title" size="lg">
      <h2 id="shortcuts-title" className="t-h3">
        Atajos de teclado
      </h2>
      <p className={`t-small ${styles.note}`}>Los atajos de una letra no actúan mientras escribes en un campo.</p>
      <div className={styles.grid}>
        {scopes.map((scope) => (
          <section key={scope} aria-label={scope}>
            <h3 className={`t-h4 ${styles.scope}`}>{scope}</h3>
            <dl className={styles.list}>
              {SHORTCUTS.filter((s) => s.scope === scope).map((s) => (
                <div key={s.text} className={styles.row}>
                  <dt>
                    {s.keys.map((k, i) => (k === '–' ? <span key={i} aria-hidden="true"> a </span> : <Kbd key={i}>{k}</Kbd>))}
                  </dt>
                  <dd>{s.text}</dd>
                </div>
              ))}
            </dl>
          </section>
        ))}
      </div>
      <div className={styles.actions}>
        <Button variant="primary" onClick={onClose} data-autofocus>
          Cerrar
        </Button>
      </div>
    </Dialog>
  );
}
