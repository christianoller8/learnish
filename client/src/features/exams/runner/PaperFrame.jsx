import { useCallback, useEffect, useRef, useState } from 'react';
import { Button, ConfirmDialog, TimerChip } from '../../../design/index.js';
import { useApi } from '../../../lib/api/ApiProvider.jsx';
import { errorMessage } from '../../../lib/api/errors.js';
import { toast } from '../../../lib/toast/store.js';
import { PlayerHeader } from '../../practice/player/PlayerHeader.jsx';
import { secondsLeftText } from '../logic.js';
import { useExamClock } from '../useExamClock.js';
import styles from './PaperFrame.module.css';

/**
 * Frame of a running paper: header with title, navigator, countdown and "Entregar paper"; warnings at 10, 5
 * and 1 minute (announced in a `role="status"`), heartbeats to the server, pause (practice mode) and the
 * confirmation before handing in. When the clock reaches zero it hands the paper in (`autoSubmit`), except for
 * Speaking, where the clock is only a guide.
 *
 * `children` is a render function that receives the remaining milliseconds. `onPausedChange` reports the pause
 * state to the runner so it can stop what lives outside the frame (the Listening audio).
 *
 * @param {{ session: any, paper: any, examTitle: string, label: string, navigator?: import('react').ReactNode, extras?: import('react').ReactNode,
 *   autoSubmit?: boolean, onPausedChange?: (paused: boolean) => void, describe: (remainingMs: number) => string, onSubmit: (options: { auto: boolean }) => Promise<void>,
 *   onAbandon: () => void, children: (clock: { remainingMs: number, paused: boolean, busy: boolean }) => import('react').ReactNode }} props
 */
export function PaperFrame({ session, paper, examTitle, label, navigator, extras, autoSubmit = true, onPausedChange, describe, onSubmit, onAbandon, children }) {
  const api = useApi();
  const [paused, setPaused] = useState(false);
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [confirmAbandon, setConfirmAbandon] = useState(false);
  const [announce, setAnnounce] = useState(null);
  const submitting = useRef(false);
  // What the client believes (counting or not) and a counter of pause/resume changes, to drop stale heartbeat answers.
  const counting = useRef(true);
  const epoch = useRef(0);
  const sync = useRef(/** @type {(ms: number) => void} */ (() => {}));

  const heartbeat = useCallback(
    ({ keepalive }) => {
      const sent = epoch.current;
      api
        .examTimer(session.id, 'heartbeat', { keepalive })
        .then((data) => {
          // The server stopped this timer (hidden or throttled tab, a second tab): follow it instead of counting alone.
          if (data?.timer?.running !== false || !counting.current || epoch.current !== sent) return;
          sync.current(data.timer.remainingMs);
          setPaused(true);
        })
        .catch(() => {
          /* a missed heartbeat only means the server settles up to the last one */
        });
    },
    [api, session.id],
  );

  const submit = useCallback(
    async (auto) => {
      if (submitting.current) return;
      submitting.current = true;
      setBusy(true);
      try {
        await onSubmit({ auto });
      } catch (error) {
        submitting.current = false;
        setBusy(false);
        toast({ kind: 'error', title: 'No he podido entregar el paper', body: errorMessage(error), key: 'exam-submit' });
      }
    },
    [onSubmit],
  );

  const { remainingMs, seconds, sync: syncClock } = useExamClock({
    initialMs: paper.timer.remainingMs,
    running: !paused && !busy,
    onHeartbeat: heartbeat,
    onWarning: (minutes, left) => setAnnounce({ minutes, text: minutes === 1 ? 'Queda 1 minuto.' : `Quedan ${secondsLeftText(minutes * 60_000)}.`, left }),
    onExpire: () => {
      if (autoSubmit) {
        toast({ kind: 'info', title: 'Se ha acabado el tiempo', body: 'El paper se entrega solo con lo que tenías.', key: 'exam-time' });
        submit(true);
      } else setAnnounce({ minutes: 0, text: 'Se ha pasado el tiempo orientativo de Speaking.', left: 0 });
    },
  });

  useEffect(() => {
    sync.current = syncClock;
    counting.current = !paused && !busy;
    onPausedChange?.(paused);
    epoch.current += 1;
  }, [syncClock, paused, busy, onPausedChange]);

  useEffect(() => {
    if (!announce) return undefined;
    const timer = setTimeout(() => setAnnounce(null), 12_000);
    return () => clearTimeout(timer);
  }, [announce]);

  const togglePause = async () => {
    try {
      if (paused && !session.allowPause) {
        // Exam mode: the server rejects timer resume, but starting an already started paper resumes its stopped timer.
        const data = await api.startExamPaper(session.id, paper.paper);
        const timer = data?.session?.papers?.find((p) => p.paper === paper.paper)?.timer;
        if (timer) sync.current(timer.remainingMs);
        setPaused(false);
        return;
      }
      await api.examTimer(session.id, paused ? 'resume' : 'pause');
      setPaused(!paused);
    } catch (error) {
      toast({ kind: 'error', title: paused ? 'No he podido reanudar' : 'No he podido pausar', body: errorMessage(error), key: 'exam-pause' });
    }
  };

  const tone = announce?.minutes === 1 ? 'critical' : announce?.minutes === 5 ? 'warning' : 'info';
  return (
    <div className={styles.frame}>
      <PlayerHeader
        onExit={() => setConfirmAbandon(true)}
        exitLabel="Abandonar el simulacro"
        crumbs={examTitle}
        title={label}
        navigator={navigator}
        right={
          <>
            {extras}
            {session.allowPause && (
              <Button variant="secondary" size="sm" icon={paused ? 'play' : 'pause'} onClick={togglePause}>
                {paused ? 'Reanudar' : 'Pausar'}
              </Button>
            )}
            <TimerChip seconds={seconds} mode="countdown" paused={paused} label="Tiempo del paper" />
            <Button variant="primary" size="sm" loading={busy} disabled={paused} onClick={() => setConfirm(true)}>
              Entregar paper
            </Button>
          </>
        }
      />
      <p className={`${styles.announce} ${announce ? styles[tone] : ''}`} role="status">
        {announce?.text ?? ''}
      </p>
      {paused && (
        <div className={styles.paused}>
          <h2 className="t-h2">Paper en pausa</h2>
          <p className="t-lead">El tiempo está parado. Reanuda cuando estés listo.</p>
          <Button variant="primary" size="lg" icon="play" onClick={togglePause}>
            Reanudar
          </Button>
        </div>
      )}
      <div hidden={paused}>{children({ remainingMs, paused, busy })}</div>
      <ConfirmDialog
        open={confirm}
        title="¿Entregar este paper?"
        text={describe(remainingMs)}
        confirmLabel="Entregar paper"
        cancelLabel="Seguir"
        onCancel={() => setConfirm(false)}
        onConfirm={() => {
          setConfirm(false);
          submit(false);
        }}
      />
      <ConfirmDialog
        open={confirmAbandon}
        title="¿Abandonar el simulacro?"
        text="Se cierra esta sesión y la próxima vez empezarás de cero. Lo que ya has entregado cuenta como repaso."
        confirmLabel="Abandonar"
        cancelLabel="Seguir en el simulacro"
        danger
        onCancel={() => setConfirmAbandon(false)}
        onConfirm={() => {
          setConfirmAbandon(false);
          onAbandon();
        }}
      />
    </div>
  );
}
