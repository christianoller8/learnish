import { useEffect, useRef, useState } from 'react';
import { Banner, Button } from '../../design/index.js';
import { ExaminerVoice } from './ExaminerVoice.jsx';
import { LevelMeter } from './LevelMeter.jsx';
import { PhaseTimer } from './PhaseTimer.jsx';
import { recorderErrorMessage } from './recorder.js';
import { useCountdown } from './useCountdown.js';
import styles from './PhaseRun.module.css';

/**
 * One timed phase of a Speaking part: the examiner's words, the countdown ring and the recorder. "Empezar"
 * starts the countdown (and the microphone when the phase is recorded); at zero or on "Parar" the take ends
 * and goes to `onTake`. Remount it per phase (`key`). Without a microphone (denied, none, or by choice) the
 * phase runs the same, only without recording.
 *
 * @param {{ phase: import('./phases.js').Phase, recorder: ReturnType<typeof import('./recorder.js').useRecorder>, noRecording: boolean,
 *   onNoRecording: () => void, onTake: (take: { blob: Blob, durationMs: number, promptIndex: number }) => void,
 *   isLast: boolean, onNext: () => void }} props
 */
export function PhaseRun({ phase, recorder, noRecording, onNoRecording, onTake, isLast, onNext }) {
  const [status, setStatus] = useState('ready'); // ready | running | done
  const handled = useRef(false);
  const { state, level, start, stop, reset } = recorder;
  const needsMic = phase.recordable && !noRecording;

  const finish = () => {
    setStatus('done');
    if (needsMic) stop();
  };
  const { seconds } = useCountdown({ ms: phase.seconds * 1000, running: status === 'running', onDone: finish });

  const begin = async () => {
    if (needsMic) {
      const ok = await start();
      if (!ok) return; // the error banner offers to go on without recording
    }
    setStatus('running');
  };

  // The finished take goes up once.
  useEffect(() => {
    if (state.status === 'ready' && state.blob && !handled.current && phase.promptIndex != null) {
      handled.current = true;
      onTake({ blob: state.blob, durationMs: state.durationMs, promptIndex: phase.promptIndex });
      reset();
    }
  }, [state, phase.promptIndex, onTake, reset]);

  const error = state.status === 'error' ? state.error : null;
  const recording = state.status === 'recording';
  const saving = status === 'done' && needsMic && (state.status === 'stopping' || state.status === 'recording');

  return (
    <section className={styles.phase} aria-labelledby={`phase-${phase.id}`}>
      <div className={styles.prompt}>
        <p className={styles.label} id={`phase-${phase.id}`}>
          {phase.label}
        </p>
        <p className={styles.text} lang="en">
          {phase.text}
        </p>
        <div className={styles.promptActions}>
          <ExaminerVoice lines={[{ text: phase.text }]} />
        </div>
        {phase.hint && <p className={styles.hint}>{phase.hint}</p>}
      </div>

      <div className={styles.controls}>
        <PhaseTimer seconds={seconds} totalSeconds={phase.seconds} label={phase.label} running={status === 'running'} />
        <div className={styles.recorder}>
          {needsMic && (
            <p className={styles.state} role="status">
              <span className={recording ? styles.dotOn : styles.dot} aria-hidden="true" />
              {recording ? 'Grabando…' : saving ? 'Guardando la toma…' : status === 'done' ? 'Toma terminada' : state.status === 'requesting' ? 'Pidiendo permiso…' : 'Listo para grabar'}
              <LevelMeter level={level} active={recording} />
            </p>
          )}
          {!phase.recordable && status === 'running' && <p className={styles.state}>Lee con calma, aún no hables.</p>}
          {noRecording && phase.recordable && <p className={styles.state}>Sin grabar: habla en voz alta y autoevalúate después.</p>}
          <div className={styles.buttons}>
            {status === 'ready' && (
              <Button variant="primary" size="lg" icon={needsMic ? 'record' : 'play'} loading={state.status === 'requesting'} onClick={begin}>
                {needsMic ? 'Empezar a grabar' : 'Empezar'}
              </Button>
            )}
            {status === 'running' && (
              <Button variant="secondary" size="lg" icon="stop" onClick={finish}>
                {phase.recordable ? 'Parar' : 'Ya he leído'}
              </Button>
            )}
            {status === 'done' && (
              <Button variant="primary" size="lg" iconAfter={isLast ? 'check' : 'arrow-right'} disabled={saving} onClick={onNext}>
                {isLast ? 'Terminar la parte' : 'Siguiente'}
              </Button>
            )}
          </div>
        </div>
      </div>

      {error && (
        <Banner
          kind="warning"
          title="No puedo grabar ahora"
          action={
            <Button size="sm" variant="secondary" onClick={onNoRecording}>
              Seguir sin grabar
            </Button>
          }
        >
          {recorderErrorMessage(error)}
        </Banner>
      )}
    </section>
  );
}
