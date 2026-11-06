import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useRoute } from 'wouter';
import { AnimatedNumber, Banner, Button, ComponentChip, EmptyState, Icon, Skeleton } from '../../design/index.js';
import { useApi } from '../../lib/api/ApiProvider.jsx';
import { ApiError, errorMessage } from '../../lib/api/errors.js';
import { qk } from '../../lib/query/keys.js';
import { useRewardingMutation } from '../../lib/query/useRewardingMutation.js';
import { navigate } from '../../lib/router/hashLocation.js';
import { toast } from '../../lib/toast/store.js';
import { useSkeletonGate } from '../../lib/utils/useSkeletonGate.js';
import { useTask } from '../practice/hooks.js';
import { PlayerHeader } from '../practice/player/PlayerHeader.jsx';
import { RubricRow } from '../writing/RubricRow.jsx';
import { allScored } from '../writing/rubric.js';
import { ExaminerVoice } from './ExaminerVoice.jsx';
import { PhaseRun } from './PhaseRun.jsx';
import { RadialDiagram } from './RadialDiagram.jsx';
import { RecordingList } from './RecordingList.jsx';
import { SceneCard } from './SceneCard.jsx';
import { buildPhases, formatPhaseSeconds, partTitle, totalSeconds } from './phases.js';
import { useRecorder } from './recorder.js';
import { SPEAKING_CRITERIA, speakingRaw } from './rubric.js';
import styles from './SpeakingTaskPage.module.css';

const partOf = (type) => Number(type.split('.p')[1]);

/** What the part is about: the materials that stay on screen during the phases. */
function Materials({ task }) {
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

/** Five-criteria self assessment after the part; saved with `POST /api/speaking/assessments`. */
function Assessment({ task, onSaved }) {
  const api = useApi();
  const [scores, setScores] = useState({});
  const [notes, setNotes] = useState('');
  const [tried, setTried] = useState(false);
  const [result, setResult] = useState(null);
  const complete = allScored(scores, SPEAKING_CRITERIA);

  const save = useRewardingMutation((payload) => api.createSpeakingAssessment(payload), {
    extraInvalidate: [qk.speaking.all, qk.tasks.all, qk.catalog],
    onSuccess: (data) => {
      setResult(data.assessment);
      onSaved?.(data);
    },
    onError: (error) => toast({ kind: 'error', title: 'No he podido guardar la autoevaluación', body: errorMessage(error), key: 'speaking-assess' }),
  });

  if (result) {
    return (
      <section className={styles.section} aria-labelledby="assess-title">
        <h2 id="assess-title" className="t-h3">
          Autoevaluación guardada
        </h2>
        <p className={styles.score}>
          <AnimatedNumber value={result.rawTotal} className="t-display" />
          <span className="t-lead">de 60 puntos</span>
        </p>
        {!result.isFirst && <p className={styles.note}>Es un repaso: da XP, pero no cuenta para tu precisión.</p>}
        <div className={styles.actions}>
          <Button variant="primary" href="/practice?paper=speaking">
            Volver a Speaking
          </Button>
          <Button variant="ghost" icon="repeat" href={`/speaking/task/${task.id}`} onClick={() => window.scrollTo(0, 0)}>
            Repetir la parte
          </Button>
        </div>
      </section>
    );
  }
  return (
    <section className={styles.section} aria-labelledby="assess-title">
      <h2 id="assess-title" className="t-h3">
        Autoevaluación
      </h2>
      <p className={styles.lead}>Escúchate si has grabado y puntúate de 0 a 5 en cada criterio, como un examinador.</p>
      <div>
        {SPEAKING_CRITERIA.map((criterion) => (
          <RubricRow key={criterion.id} criterion={criterion} value={scores[criterion.id]} invalid={tried} onChange={(value) => setScores((prev) => ({ ...prev, [criterion.id]: value }))} />
        ))}
      </div>
      <label className={styles.notesLabel} htmlFor="speaking-notes">
        Notas para ti (opcional)
      </label>
      <textarea id="speaking-notes" className={styles.notes} rows={3} maxLength={1000} value={notes} onChange={(event) => setNotes(event.target.value)} />
      <div className={styles.actions}>
        <Button
          variant="primary"
          loading={save.isPending}
          onClick={() => {
            if (!complete) {
              setTried(true);
              return;
            }
            save.mutate({ taskId: task.id, scores, ...(notes.trim() ? { notes: notes.trim() } : {}) });
          }}
        >
          Guardar autoevaluación
        </Button>
        {complete && (
          <span className={styles.preview} aria-live="polite">
            Total: <b className="num">{speakingRaw(scores)}</b> de 60
          </span>
        )}
        {tried && !complete && (
          <p className={styles.error} role="alert">
            <Icon name="alert" size={16} /> Puntúa los cinco criterios
          </p>
        )}
      </div>
    </section>
  );
}

function Session({ task }) {
  const api = useApi();
  const queryClient = useQueryClient();
  const part = partOf(task.type);
  const phases = useMemo(() => buildPhases(task), [task]);
  const [stage, setStage] = useState('intro');
  const [index, setIndex] = useState(0);
  const [noRecording, setNoRecording] = useState(false);
  const [failed, setFailed] = useState({});
  const recorder = useRecorder({ maxMs: 180_000 });
  const labels = useMemo(() => Object.fromEntries(phases.filter((p) => p.promptIndex != null).map((p) => [p.promptIndex, p.label])), [phases]);

  const recordings = useQuery({ queryKey: qk.speaking.recordings({ taskId: task.id }), queryFn: ({ signal }) => api.listRecordings({ taskId: task.id }, { signal }) });
  const refreshRecordings = useCallback(() => queryClient.invalidateQueries({ queryKey: qk.speaking.all }), [queryClient]);

  const upload = useRewardingMutation(({ blob, durationMs, promptIndex }) => api.uploadRecording({ taskId: task.id, part, promptIndex, durationMs: Math.min(durationMs, 300_000) }, blob), {
    onSuccess: (_data, { promptIndex }) => {
      setFailed((prev) => {
        const next = { ...prev };
        delete next[promptIndex];
        return next;
      });
      refreshRecordings();
    },
    onError: (error, { blob, durationMs, promptIndex }) => {
      setFailed((prev) => ({ ...prev, [promptIndex]: { promptIndex, blob, durationMs, localUrl: URL.createObjectURL(blob), error: errorMessage(error) } }));
    },
  });

  const onTake = useCallback((take) => upload.mutate(take), [upload]);
  const retry = (promptIndex) => {
    const take = failed[promptIndex];
    if (take) upload.mutate({ blob: take.blob, durationMs: take.durationMs, promptIndex });
  };

  useEffect(
    () => () => {
      for (const take of Object.values(failed)) URL.revokeObjectURL(take.localUrl);
    },
    [failed],
  );

  const start = () => {
    setIndex(0);
    setStage('phases');
    window.scrollTo(0, 0);
  };
  const next = () => (index < phases.length - 1 ? setIndex(index + 1) : setStage('review'));
  const phase = phases[index];
  const saved = recordings.data?.items ?? [];
  const intro = task.examinerIntro ?? task.examinerPrompt;

  return (
    <div className={styles.root}>
      <PlayerHeader
        onExit={() => navigate('/practice?paper=speaking')}
        crumbs={`Speaking / Part ${part}`}
        title={task.title}
        titleLang="en"
        right={stage === 'phases' ? <span className={styles.progress}>Fase {index + 1} de {phases.length}</span> : null}
      />
      <main className={styles.main}>
        <div className={styles.head}>
          <h1 className="t-h2" lang="en">
            {partTitle(task.type)}
          </h1>
          <ComponentChip component="speaking" />
        </div>
        <p className={styles.rubric} lang="en">
          {task.instructions}
        </p>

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
            <section className={styles.section} aria-labelledby="plan-title">
              <h2 id="plan-title" className="t-h3">
                Cómo va esta parte
              </h2>
              <ol className={styles.plan}>
                {phases.map((p) => (
                  <li key={p.id}>
                    <span>{p.label}</span>
                    <b className="num">{formatPhaseSeconds(p.seconds)}</b>
                    {!p.recordable && <small>sin grabar</small>}
                  </li>
                ))}
              </ol>
              <p className={styles.note}>
                En total, unos {formatPhaseSeconds(totalSeconds(phases))}. Los tiempos son orientativos, como en el examen. Se graba con tu micrófono; si no puedes o no quieres, haz la parte igualmente.
              </p>
              <div className={styles.actions}>
                <Button variant="primary" size="lg" icon="mic" onClick={start}>
                  Empezar la parte
                </Button>
                <Button variant="ghost" onClick={() => setNoRecording((v) => !v)} aria-pressed={noRecording}>
                  {noRecording ? 'Voy a grabar' : 'Hacerla sin grabar'}
                </Button>
              </div>
              {noRecording && <Banner kind="info">Esta vez no se grabará nada. Al terminar te autoevalúas igual.</Banner>}
            </section>
            <RecordingList recordings={saved} labels={labels} onDeleted={refreshRecordings} title="Tus grabaciones anteriores" />
          </>
        )}

        {stage === 'phases' && phase && (
          <>
            <Materials task={task} />
            <PhaseRun
              key={phase.id}
              phase={phase}
              recorder={recorder}
              noRecording={noRecording}
              onNoRecording={() => {
                setNoRecording(true);
                recorder.reset();
              }}
              onTake={onTake}
              isLast={index === phases.length - 1}
              onNext={next}
            />
            {upload.isPending && <p className={styles.note}>Subiendo la toma…</p>}
            {task.usefulLanguage?.length > 0 && (
              <details className={styles.useful}>
                <summary>Lenguaje útil</summary>
                <ul lang="en">
                  {task.usefulLanguage.map((phrase) => (
                    <li key={phrase}>{phrase}</li>
                  ))}
                </ul>
              </details>
            )}
          </>
        )}

        {stage === 'review' && (
          <>
            <RecordingList
              recordings={saved}
              labels={labels}
              failed={Object.values(failed)}
              onRetry={retry}
              onDeleted={refreshRecordings}
              title={noRecording && saved.length === 0 ? 'Sin grabaciones' : 'Escúchate'}
            />
            {noRecording && saved.length === 0 && <p className={styles.note}>Has hecho la parte sin grabar. Puntúate con lo que recuerdes.</p>}
            <Assessment task={task} />
            <div className={styles.actions}>
              <Button variant="ghost" icon="repeat" onClick={() => setStage('intro')}>
                Repetir la parte
              </Button>
            </div>
          </>
        )}
      </main>
    </div>
  );
}

/** `/speaking/task/:taskId`: one Speaking part with examiner voice, timers, recorder and self assessment. */
export default function SpeakingTaskPage() {
  const [, route] = useRoute('/speaking/task/:taskId');
  const taskId = route?.taskId ?? '';
  const query = useTask(taskId);
  const showSkeleton = useSkeletonGate(query.isPending);

  if (query.isError) {
    const missing = query.error instanceof ApiError && query.error.status === 404;
    return (
      <div className={styles.centered}>
        {missing ? (
          <EmptyState icon="search" title="No encuentro esta tarea" action={<Button href="/speaking">Ir a Speaking</Button>} />
        ) : (
          <Banner kind="error" title="No he podido abrir la tarea" action={<Button size="sm" onClick={() => query.refetch()}>Reintentar</Button>}>
            {errorMessage(query.error)}
          </Banner>
        )}
      </div>
    );
  }
  if (!query.data) {
    return (
      <div className={styles.centered} aria-busy="true">
        {showSkeleton && <Skeleton height={260} />}
      </div>
    );
  }
  return <Session key={query.data.task.id} task={query.data.task} />;
}
