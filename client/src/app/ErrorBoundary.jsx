import { Component, createContext, useContext } from 'react';
import { Button } from '../design/ui/Button.jsx';
import { Icon } from '../design/icons/Icon.jsx';
import styles from './ErrorBoundary.module.css';

/** Context with the error reporter (`report(error)`), provided by `App`. */
export const ErrorReporterContext = createContext({ report: () => {} });
export const useErrorReporter = () => useContext(ErrorReporterContext);

/**
 * Error boundary with the "Algo se ha roto en esta pantalla" fallback (DESIGN.md §8.13).
 * One wraps the whole app and one wraps each route, so a failing screen never takes the rest down.
 * Reports to `POST /api/client-errors` through the reporter in context. `resetKeys` (e.g. the route path)
 * clears the error when they change.
 *
 * @extends {Component<{ children: import('react').ReactNode, resetKeys?: unknown[], scope?: 'app'|'route' }, { error: Error|null }>}
 */
export class ErrorBoundary extends Component {
  static contextType = ErrorReporterContext;

  state = { error: null };

  static getDerivedStateFromError(error) {
    return { error };
  }

  componentDidCatch(error) {
    this.context?.report?.(error);
  }

  componentDidUpdate(prev) {
    if (this.state.error && prev.resetKeys && this.props.resetKeys && prev.resetKeys.some((k, i) => k !== this.props.resetKeys[i])) {
      this.setState({ error: null });
    }
  }

  reset = () => this.setState({ error: null });

  render() {
    if (!this.state.error) return this.props.children;
    return <ErrorFallback onRetry={this.reset} scope={this.props.scope} />;
  }
}

/**
 * The fallback screen. `onRetry` resets the boundary.
 * @param {{ onRetry: () => void, scope?: 'app'|'route' }} props
 */
export function ErrorFallback({ onRetry, scope = 'route' }) {
  return (
    <div className={styles.wrap} role="alert">
      <span className={styles.slot} aria-hidden="true">
        <Icon name="alert" size={32} />
      </span>
      <h1 className="t-h2">Algo se ha roto en esta pantalla</h1>
      <p className={`t-lead ${styles.lead}`}>Tus datos están a salvo. Puedes volver a intentarlo o ir a Inicio.</p>
      <div className={styles.actions}>
        <Button variant="primary" icon="refresh" onClick={onRetry}>
          Volver a intentarlo
        </Button>
        {scope === 'app' ? (
          <a className={styles.homeLink} href="#/" onClick={onRetry}>
            Ir a Inicio
          </a>
        ) : (
          <Button variant="secondary" href="/" onClick={onRetry}>
            Ir a Inicio
          </Button>
        )}
      </div>
    </div>
  );
}
