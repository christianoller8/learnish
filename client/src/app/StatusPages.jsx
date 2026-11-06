import { Icon } from '../design/icons/Icon.jsx';
import { Button } from '../design/ui/Button.jsx';
import styles from './StatusPages.module.css';

function Hole({ icon, title, text, children }) {
  return (
    <div className={styles.wrap}>
      <span className={styles.slot} aria-hidden="true">
        <Icon name={icon} size={32} />
      </span>
      <h1 className="t-h2">{title}</h1>
      {text ? <p className={`t-lead ${styles.lead}`}>{text}</p> : null}
      {children}
    </div>
  );
}

/** 404: "Esta página no existe." */
export function NotFoundPage() {
  return (
    <Hole icon="search" title="Esta página no existe.">
      <Button variant="primary" href="/">
        Ir a Inicio
      </Button>
    </Hole>
  );
}

/** Placeholder for a route whose feature is not built yet: "Esta sección está en camino." */
export function ComingSoonPage() {
  return (
    <Hole icon="album" title="Esta sección está en camino." text="Todavía no está lista, pero llegará pronto.">
      <Button variant="primary" href="/">
        Ir a Inicio
      </Button>
    </Hole>
  );
}

/** Page-level skeleton shown while a lazy route loads. */
export function PageFallback() {
  return <div className={styles.fallback} aria-busy="true" aria-label="Cargando" />;
}
