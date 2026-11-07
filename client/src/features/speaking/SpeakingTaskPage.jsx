import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useRoute } from 'wouter';
import { AnimatedNumber, Banner, Button, ComponentChip, EmptyState, Icon, Skeleton } from '../../design/index.js';
import { useApi } from '../../lib/api/ApiProvider.jsx';
import { ApiError, errorMessage } from '../../lib/api/errors.js';
import { useProfile } from '../../lib/query/hooks.js';
import { qk } from '../../lib/query/keys.js';
import { useRewardingMutation } from '../../lib/query/useRewardingMutation.js';
import { navigate } from '../../lib/router/hashLocation.js';
import { toast } from '../../lib/toast/store.js';
import { useSkeletonGate } from '../../lib/utils/useSkeletonGate.js';
import { useTask } from '../practice/hooks.js';
import { PlayerHeader } from '../practice/player/PlayerHeader.jsx';
import { AssessmentForm } from './AssessmentForm.jsx';
import { Materials } from './Materials.jsx';
import { ExaminerVoice } from './ExaminerVoice.jsx';
import { PhaseRun } from './PhaseRun.jsx';
import { RecordingList } from './RecordingList.jsx';
import { SpeakingFeedbackPanel } from './SpeakingFeedbackPanel.jsx';
import { SpeechConsentDialog } from './SpeechConsentDialog.jsx';
import { useRecognition } from './recognition.js';
import { buildPhases, formatPhaseSeconds, partTitle, totalSeconds } from './phases.js';
import { useRecorder } from './recorder.js';
import styles from './SpeakingTaskPage.module.css';

const partOf = (type) => Number(type.split('.p')[1]);

const DECLINED_KEY = 'learnish.speech.declined';
/** "Ahora no" is remembered for the browser session, so the dialog does not come back on every visit. */
function readDeclined() {
  try {
    return globalThis.sessionStorage?.getItem(DECLINED_KEY) === '1';
  } catch {
    return false;
  }
}
function rememberDeclined() {
  try {
    globalThis.sessionStorage?.setItem(DECLINED_KEY, '1');
  } catch {
    /* storage unavailable: it will ask again next time */
  }
}

/** Said when the browser cannot transcribe (no API, no consent or an error): the learner can type the text instead. */
function ManualNotice() {
  return (
    <Banner kind="info" className={styles.manual}>
      La transcripción automática no está disponible. Puedes grabar y autoevaluarte como siempre, o escribir tú lo que has dicho para pedir feedback.
    </Banner>
  );
}

/** Self assessment after a part: five criteria, then back to Speaking or repeat the part. */
function Assessment({ task }) {
  return (
    <AssessmentForm
      target={{ taskId: task.id }}
      renderDone={() => (
        <div className={styles.actions}>
          <Button variant="primary" href="/practice?paper=speaking">
            Volver a Speaking
          </Button>
          <Button variant="ghost" icon="repeat" href={`/speaking/task/${task.id}`} onClick={() => window.scrollTo(0, 0)}>
            Repetir la parte
          </Button>
        </div>
      )}
    />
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
  // Preview URL of each failed take, revoked only when that take goes away (or on unmount), never while it is shown.
  const previews = useRef(new Map());
  const dropPreview = useCallback((promptIndex) => {
    const url = previews.current.get(promptIndex);
    if (url) URL.revokeObjectURL(url);
    previews.current.delete(promptIndex);
  }, []);
  const recorder = useRecorder({ maxMs: 180_000 });
  const recognition = useRecognition();
  const profile = useProfile();
  const consent = profile.data?.speechConsent === true;
  const [declined, setDeclined] = useState(readDeclined);
  const [consentOpen, setConsentOpen] = useState(false);
  const [consenting, setConsenting] = useState(false);
  // Automatic transcription needs the browser API, the learner's own consent and a recorded take.
  const transcribe = recognition.supported && consent && !declined && !noRecording;
  const manualMode = !noRecording && (!transcribe || recognition.state.status === 'manual');
  const labels = useMemo(() => Object.fromEntries(phases.filter((p) => p.promptIndex != null).map((p) => [p.promptIndex, p.label])), [phases]);

  const recordings = useQuery({ queryKey: qk.speaking.recordings({ taskId: task.id }), queryFn: ({ signal }) => api.listRecordings({ taskId: task.id }, { signal }) });
  const refreshRecordings = useCallback(() => queryClient.invalidateQueries({ queryKey: qk.speaking.all }), [queryClient]);

  const saveTranscript = useCallback(
    async (recordingId, transcript) => {
      try {
        await api.saveRecordingTranscript(recordingId, { text: transcript.text, lang: 'en-GB', engine: 'web-speech', edited: false, confidence: transcript.confidence });
      } catch (error) {
        toast({ kind: 'error', title: 'No he podido guardar la transcripción', body: `${errorMessage(error)} Puedes escribirla debajo de la grabación.`, key: 'transcript-save' });
      } finally {
        queryClient.invalidateQueries({ queryKey: qk.speaking.all });
      }
    },
    [api, queryClient],
  );

  const upload = useRewardingMutation(({ blob, durationMs, promptIndex }) => api.uploadRecording({ taskId: task.id, part, promptIndex, durationMs: Math.min(durationMs, 300_000) }, blob), {
    onSuccess: (data, { promptIndex, transcript }) => {
      if (transcript?.text && data?.recording?.id != null) saveTranscript(data.recording.id, transcript);
      dropPreview(promptIndex);
      setFailed((prev) => {
        const next = { ...prev };
        delete next[promptIndex];
        return next;
      });
      refreshRecordings();
    },
    onError: (error, { blob, durationMs, promptIndex, transcript }) => {
      dropPreview(promptIndex);
      const localUrl = URL.createObjectURL(blob);
      previews.current.set(promptIndex, localUrl);
      setFailed((prev) => ({ ...prev, [promptIndex]: { promptIndex, blob, durationMs, transcript, localUrl, error: errorMessage(error) } }));
    },
  });

  const onTake = useCallback((take) => upload.mutate(take), [upload]);
  const retry = (promptIndex) => {
    const take = failed[promptIndex];
    if (take) upload.mutate({ blob: take.blob, durationMs: take.durationMs, promptIndex, transcript: take.transcript });
  };

  useEffect(() => {
    const urls = previews.current;
    return () => {
      for (const url of urls.values()) URL.revokeObjectURL(url);
      urls.clear();
    };
  }, []);

  const begin = () => {
    setIndex(0);
    setStage('phases');
    window.scrollTo(0, 0);
  };
  // The first take with transcription asks for its own consent (it is not the AI consent).
  const start = () => {
    if (recognition.supported && profile.isSuccess && !consent && !declined && !noRecording) setConsentOpen(true);
    else begin();
  };
  const acceptConsent = async () => {
    setConsenting(true);
    try {
      await api.updateProfile({ speechConsent: true });
      await queryClient.invalidateQueries({ queryKey: qk.profile });
      setConsentOpen(false);
      begin();
    } catch (error) {
      toast({ kind: 'error', title: 'No he podido guardar tu consentimiento', body: errorMessage(error), key: 'speech-consent' });
    } finally {
      setConsenting(false);
    }
  };
  const declineConsent = () => {
    setDeclined(true);
    rememberDeclined();
    setConsentOpen(false);
    begin();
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
            <RecordingList recordings={saved} labels={labels} onDeleted={refreshRecordings} onTranscriptSaved={refreshRecordings} title="Tus grabaciones anteriores" />
            {saved.length > 0 && <SpeakingFeedbackPanel taskId={task.id} recordings={saved} />}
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
              recognition={recognition}
              transcribe={transcribe}
            />
            {manualMode && phase.recordable && <ManualNotice />}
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
            {manualMode && <ManualNotice />}
            <RecordingList
              recordings={saved}
              labels={labels}
              failed={Object.values(failed)}
              onRetry={retry}
              onDeleted={refreshRecordings}
              onTranscriptSaved={refreshRecordings}
              title={noRecording && saved.length === 0 ? 'Sin grabaciones' : 'Escúchate'}
            />
            {saved.length > 0 && <SpeakingFeedbackPanel taskId={task.id} recordings={saved} />}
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
      <SpeechConsentDialog open={consentOpen} busy={consenting} onAccept={acceptConsent} onDecline={declineConsent} />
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
