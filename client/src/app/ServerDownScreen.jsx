import { useQueryClient } from '@tanstack/react-query';
import { AnimatePresence, motion } from 'motion/react';
import { useCallback, useEffect, useState, useSyncExternalStore } from 'react';
import { Icon } from '../design/icons/Icon.jsx';
import { Button } from '../design/ui/Button.jsx';
import { useApi } from '../lib/api/ApiProvider.jsx';
import { serverStatus } from '../lib/api/serverStatus.js';
import { dur } from '../lib/motion.js';
import { useReducedMotion } from './ThemeProvider.jsx';
import styles from './ServerDownScreen.module.css';

const RETRY_MS = 3000;
const MotionDiv = motion.div;

/**
 * Full-screen cover shown while the API cannot be reached (DESIGN.md §8.13, ARCHITECTURE §8.9).
 * Polls `GET /api/health` every 3 s and has a "Reintentar ahora" button. When the server answers, it
 * fades out and every query is invalidated so the app refreshes itself.
 */
export function ServerDownScreen() {
  const api = useApi();
  const queryClient = useQueryClient();
  const reduced = useReducedMotion();
  const down = useSyncExternalStore(serverStatus.subscribe, serverStatus.isDown, () => false);
  const [checking, setChecking] = useState(false);

  const check = useCallback(async () => {
    setChecking(true);
    try {
      await api.getHealth();
      serverStatus.reportUp();
      queryClient.invalidateQueries();
    } catch {
      /* still down: the client already reported it */
    } finally {
      setChecking(false);
    }
  }, [api, queryClient]);

  useEffect(() => {
    if (!down) return undefined;
    const timer = setInterval(check, RETRY_MS);
    return () => clearInterval(timer);
  }, [down, check]);

  return (
    <AnimatePresence>
      {down ? (
        <MotionDiv
          key="down"
          className={styles.screen}
          role="alert"
          aria-live="assertive"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1, transition: { duration: dur.base } }}
          exit={{ opacity: 0, transition: { duration: reduced ? dur.fast : dur.slow } }}
        >
          <div className={styles.slot} aria-hidden="true">
            <Icon name="plug" size={32} />
          </div>
          <h1 className="t-h2">No puedo conectar con Learnish</h1>
          <p className={`t-lead ${styles.lead}`}>
            ¿Has cerrado la ventana negra del lanzador? Vuelve a abrir LEARNISH.bat. Lo intento de nuevo cada 3 segundos.
          </p>
          <Button variant="primary" size="lg" icon="refresh" loading={checking} onClick={check}>
            Reintentar ahora
          </Button>
        </MotionDiv>
      ) : null}
    </AnimatePresence>
  );
}
