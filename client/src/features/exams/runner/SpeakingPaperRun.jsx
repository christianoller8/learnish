import { useCallback, useMemo, useState } from 'react';
import { Banner, Button, ComponentChip } from '../../../design/index.js';
import { useApi } from '../../../lib/api/ApiProvider.jsx';
import { errorMessage } from '../../../lib/api/errors.js';
import { useRewardingMutation } from '../../../lib/query/useRewardingMutation.js';
import { ExaminerVoice } from '../../speaking/ExaminerVoice.jsx';
import { Materials } from '../../speaking/Materials.jsx';
import { PhaseRun } from '../../speaking/PhaseRun.jsx';
import { buildPhases, formatPhaseSeconds, partTitle, totalSeconds } from '../../speaking/phases.js';
import { useRecorder } from '../../speaking/recorder.js';
import { PaperFrame } from './PaperFrame.jsx';
import styles from './SpeakingPaperRun.module.css';

const partOf = (task) => Number(task.type.split('.p')[1]);

/**
 * Speaking paper of the mock exam: the four parts one after another, each with its examiner prompt, timed
 * phases and recorder (recordings are tied to the session). The clock is only a guide, as in the real exam.
 * The self assessment of the whole paper happens in the report.
 *
 * @param {{ session: any, paper: any, tasks: any[], examTitle: string, onSubmit: (paper: string) => Promise<void>, onAbandon: () => void }} props
 */
export function SpeakingPaperRun({ session, paper, tasks, examTitle, onSubmit, onAbandon }) {
  const api = useApi();
  const recorder = useRecorder({ maxMs: 180_000 });
  const [taskIndex, setTaskIndex] = useState(0);
  const [stage, setStage] = useState('intro'); // intro | phases | finished
  const [phaseIndex, setPhaseIndex] = useState(0);
  const [noRecording, setNoRecording] = useState(false);
  const [failed, setFailed] = useState({});
  const task = tasks[taskIndex];
  const phases = useMemo(() => buildPhases(task), [task]);
  const phase = phases[phaseIndex];
  const intro = task.examinerIntro ?? task.examinerPrompt;

  const upload = useRewardingMutation(({ blob, durationMs, promptIndex, taskId, part }) => api.uploadRecording({ taskId, part, promptIndex, durationMs: Math.min(durationMs, 300_000), examSessionId: session.id }, blob), {
    onSuccess: (_data, { taskId, promptIndex }) =>
      setFailed((prev) => {
        const next = { ...prev };
        delete next[`${taskId}:${promptIndex}`];
        return next;
      }),
    onError: (error, vars) => setFailed((prev) => ({ ...prev, [`${vars.taskId}:${vars.promptIndex}`]: { ...vars, error: errorMessage(error) } })),
  });
  const onTake = useCallback((take) => upload.mutate({ ...take, taskId: task.id, part: partOf(task) }), [upload, task]);

  const nextPhase = () => {
    if (phaseIndex < phases.length - 1) setPhaseIndex(phaseIndex + 1);
    else if (taskIndex < tasks.length - 1) {
      setTaskIndex(taskIndex + 1);
      setPhaseIndex(0);
      setStage('intro');
    } else setStage('finished');
  };

  return (
    <PaperFrame
      session={session}
      paper={paper}
      examTitle={examTitle}
      label={`Speaking · Part ${partOf(task)}`}
      autoSubmit={false}
      describe={() => (stage === 'finished' ? 'Has hecho las cuatro partes. Después te autoevaluarás en el informe.' : `Aún no has terminado todas las partes (vas por la ${partOf(task)}). ¿Entregar el paper igualmente?`)}
      onSubmit={() => onSubmit('speaking')}
      onAbandon={onAbandon}
    >
      {() => (
        <main className={styles.main}>
          <div className={styles.head}>
            <h1 className="t-h2" lang="en">
              Part {partOf(task)}: {partTitle(task.type)}
            </h1>
            <ComponentChip component="speaking" />
          </div>
          {Object.values(failed).length > 0 && (
            <Banner
              kind="warning"
              title="Alguna grabación no se ha subido"
              action={
                <Button size="sm" variant="secondary" onClick={() => Object.values(failed).forEach((take) => upload.mutate(take))}>
                  Reintentar
                </Button>
              }
            >
              Se guarda en esta pantalla mientras sigues con el simulacro.
            </Banner>
          )}

          {stage === 'intro' && (
            <>
              {intro && (
                <section className={styles.examiner} aria-label="El examinador dice">
                  <p className={styles.say} lang="en">
                    {intro}
                  </p>
                  <ExaminerVoice lines={[{ text: intro }]} />
                </section>
              )}
              <Materials task={task} />
              <p className={styles.note}>
                {phases.length} {phases.length === 1 ? 'fase' : 'fases'}, unos {formatPhaseSeconds(totalSeconds(phases))} en total.
              </p>
              <div className={styles.actions}>
                <Button
                  variant="primary"
                  size="lg"
                  icon="mic"
                  onClick={() => {
                    setPhaseIndex(0);
                    setStage('phases');
                  }}
                >
                  Empezar la parte {partOf(task)}
                </Button>
              </div>
            </>
          )}

          {stage === 'phases' && phase && (
            <>
              <Materials task={task} />
              <PhaseRun
                key={`${task.id}:${phase.id}`}
                phase={phase}
                recorder={recorder}
                noRecording={noRecording}
                onNoRecording={() => {
                  setNoRecording(true);
                  recorder.reset();
                }}
                onTake={onTake}
                isLast={phaseIndex === phases.length - 1 && taskIndex === tasks.length - 1}
                onNext={nextPhase}
              />
            </>
          )}

          {stage === 'finished' && (
            <section className={styles.examiner}>
              <h2 className="t-h3">Has terminado las cuatro partes</h2>
              <p className="t-body">Entrega el paper con el botón de arriba. Te autoevaluarás en el informe, con el resto de notas.</p>
            </section>
          )}
        </main>
      )}
    </PaperFrame>
  );
}
