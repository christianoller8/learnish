import { useEffect, useState } from 'react';
import { Link, useRoute } from 'wouter';
import { AnimatedNumber, Banner, Button, EmptyState, Icon, SegmentedControl, Skeleton } from '../../design/index.js';
import { ApiError, errorMessage } from '../../lib/api/errors.js';
import { useApi } from '../../lib/api/ApiProvider.jsx';
import { qk } from '../../lib/query/keys.js';
import { useRewardingMutation } from '../../lib/query/useRewardingMutation.js';
import { navigate } from '../../lib/router/hashLocation.js';
import { toast } from '../../lib/toast/store.js';
import { useMediaQuery } from '../../lib/utils/useMediaQuery.js';
import { useSkeletonGate } from '../../lib/utils/useSkeletonGate.js';
import { useTask } from '../practice/hooks.js';
import { AiFeedbackPanel } from './AiFeedbackPanel.jsx';
import { RubricRow } from './RubricRow.jsx';
import { useModelAnswer, useSubmission } from './hooks.js';
import { WRITING_CRITERIA, allScored, writingTotal } from './rubric.js';
import styles from './SubmissionPage.module.css';

/** The four-criteria self assessment (saves with `PUT .../self-assessment`; XP only the first time). */
function SelfAssessment({ submission }) {
  const api = useApi();
  const [scores, setScores] = useState(() => submission.selfScores ?? {});
  const [tried, setTried] = useState(false);
  const [done, setDone] = useState(false);
  const complete = allScored(scores, WRITING_CRITERIA);
  const saved = submission.selfScores != null;

  const save = useRewardingMutation((payload) => api.saveWritingSelfAssessment(submission.id, payload), {
    extraInvalidate: [qk.writing.all, qk.tasks.all],
    onSuccess: () => setDone(true),
    onError: (error) => toast({ kind: 'error', title: 'No he podido guardar la autoevaluación', body: errorMessage(error), key: 'writing-self' }),
  });

  useEffect(() => {
    if (!done) return undefined;
    const timer = setTimeout(() => setDone(false), 1200);
    return () => clearTimeout(timer);
  }, [done]);

  return (
    <section className={styles.section} aria-labelledby="self-title">
      <div className={styles.sectionHead}>
        <h2 id="self-title" className="t-h3">
          Autoevaluación
        </h2>
        {complete && (
          <p className={styles.total} aria-live="polite">
            <AnimatedNumber value={writingTotal(scores)} className="t-num-xl" />
            <span>de 20</span>
          </p>
        )}
      </div>
      <p className={styles.lead}>Puntúa tu texto como lo haría un examinador: de 0 a 5 en cada criterio. Sé honesto, es lo que más te enseña.</p>
      <div>
        {WRITING_CRITERIA.map((criterion) => (
          <RubricRow key={criterion.id} criterion={criterion} value={scores[criterion.id]} invalid={tried} onChange={(value) => setScores((prev) => ({ ...prev, [criterion.id]: value }))} />
        ))}
      </div>
      <div className={styles.actions}>
        <Button
          variant="primary"
          loading={save.isPending}
          done={done}
          doneLabel="Guardada"
          onClick={() => {
            if (!complete) {
              setTried(true);
              return;
            }
            save.mutate(scores);
          }}
        >
          {saved ? 'Actualizar autoevaluación' : 'Guardar autoevaluación'}
        </Button>
        {tried && !complete && (
          <p className={styles.error} role="alert">
            <Icon name="alert" size={16} /> Puntúa los cuatro criterios
          </p>
        )}
      </div>
    </section>
  );
}

/** Your text next to the model answer (tabs on narrow screens), with the model's commentary and scores. */
function ModelCompare({ submission, taskId }) {
  const narrow = useMediaQuery('(max-width: 1023px)');
  const [tab, setTab] = useState('mine');
  const model = useModelAnswer(taskId, true);

  if (model.isError) {
    const locked = model.error instanceof ApiError && model.error.code === 'MODEL_ANSWER_LOCKED';
    return (
      <Banner kind={locked ? 'info' : 'error'} title={locked ? 'El modelo se desbloquea al entregar' : 'No he podido cargar el modelo'} action={locked ? null : <Button size="sm" onClick={() => model.refetch()}>Reintentar</Button>}>
        {errorMessage(model.error)}
      </Banner>
    );
  }
  if (!model.data) return <Skeleton height={200} />;
  const own = submission.selfScores;
  const mine = (
    <article className={styles.paper}>
      <h3 className="t-h4">Tu texto</h3>
      <p className={styles.words}>{submission.wordCount} palabras</p>
      <div className={styles.text} lang="en">
        {submission.text.split(/\n+/).map((p, i) => (
          <p key={i}>{p}</p>
        ))}
      </div>
    </article>
  );
  const theirs = (
    <article className={styles.paper}>
      <h3 className="t-h4">Texto modelo</h3>
      <p className={styles.words}>{model.data.wordCount} palabras</p>
      <div className={styles.text} lang="en">
        {model.data.text.split(/\n+/).map((p, i) => (
          <p key={i}>{p}</p>
        ))}
      </div>
    </article>
  );
  return (
    <div className={styles.compare}>
      {narrow ? (
        <>
          <SegmentedControl label="Texto" value={tab} onChange={setTab} options={[{ value: 'mine', label: 'Tu texto' }, { value: 'model', label: 'Modelo' }]} />
          {tab === 'mine' ? mine : theirs}
        </>
      ) : (
        <div className={styles.columns}>
          {mine}
          {theirs}
        </div>
      )}
      <div className={styles.commentary}>
        <h3 className="t-h4">Por qué funciona</h3>
        <p>{model.data.commentaryEs}</p>
        <table className={styles.table}>
          <caption className="sr-only">Puntuación del modelo frente a la tuya</caption>
          <thead>
            <tr>
              <th scope="col">Criterio</th>
              <th scope="col">Tú</th>
              <th scope="col">Modelo</th>
            </tr>
          </thead>
          <tbody>
            {WRITING_CRITERIA.map((c) => (
              <tr key={c.id}>
                <th scope="row" lang="en">
                  {c.name}
                </th>
                <td className="num">{own?.[c.id] ?? '—'}</td>
                <td className="num">{model.data.scores[c.id]}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/** `/writing/submission/:id`: self assessment, model answer and AI feedback of a submitted text. */
export default function SubmissionPage() {
  const [, route] = useRoute('/writing/submission/:id');
  const id = Number(route?.id);
  const submission = useSubmission(Number.isInteger(id) ? id : null);
  const sub = submission.data?.submission;
  const task = useTask(sub?.taskId);
  const [showModel, setShowModel] = useState(false);
  const showSkeleton = useSkeletonGate(submission.isPending);

  // A draft belongs in the editor.
  useEffect(() => {
    if (sub?.status === 'draft') navigate(`/writing/task/${sub.taskId}`, { replace: true });
  }, [sub]);

  if (submission.isError) {
    const missing = submission.error instanceof ApiError && submission.error.status === 404;
    return (
      <div className={styles.root}>
        {missing ? (
          <EmptyState icon="search" title="No encuentro esta entrega" action={<Button href="/writing">Ir a Writing</Button>} />
        ) : (
          <Banner kind="error" title="No he podido cargar la entrega" action={<Button size="sm" onClick={() => submission.refetch()}>Reintentar</Button>}>
            {errorMessage(submission.error)}
          </Banner>
        )}
      </div>
    );
  }
  if (!sub || sub.status === 'draft') {
    return (
      <div className={styles.root} aria-busy="true">
        {showSkeleton && <Skeleton height={240} />}
      </div>
    );
  }
  const revealModel = showModel || sub.selfScores != null;
  const taskData = task.data?.task;

  return (
    <div className={styles.root}>
      <Link href="/writing" className={styles.back}>
        <Icon name="arrow-left" size={16} /> Writing
      </Link>
      <h1 className="t-h2" lang="en">
        {taskData?.title ?? 'Tu entrega'}
      </h1>
      <p className={styles.meta}>
        Entregado · {sub.wordCount} palabras
        {sub.isFirstSubmission ? ' · primera entrega' : ' · repaso'}
      </p>

      {!sub.isFirstSubmission && (
        <Banner kind="info" title="Esta entrega es de repaso">
          Da XP, pero no cuenta para tu precisión: solo cuenta la primera entrega de cada tarea.
        </Banner>
      )}

      <SelfAssessment key={sub.updatedAt} submission={sub} />

      <section className={styles.section} aria-labelledby="model-title">
        <div className={styles.sectionHead}>
          <h2 id="model-title" className="t-h3">
            Texto modelo
          </h2>
        </div>
        {revealModel ? (
          <ModelCompare submission={sub} taskId={sub.taskId} />
        ) : (
          <div className={styles.locked}>
            <p>Compara con el modelo cuando hayas guardado tu autoevaluación: así la nota es tuya, no copiada.</p>
            <Button variant="ghost" size="sm" icon="eye" onClick={() => setShowModel(true)}>
              Ver el modelo sin autoevaluar
            </Button>
          </div>
        )}
      </section>

      <AiFeedbackPanel submission={sub} />

      <div className={styles.actions}>
        <Button variant="secondary" href="/writing">
          Volver a Writing
        </Button>
        <Button variant="ghost" icon="repeat" href={`/writing/task/${sub.taskId}`}>
          Escribirlo de nuevo
        </Button>
        <Button variant="ghost" icon="chart" href={`/writing/task/${sub.taskId}/history`}>
          Ver el historial de esta tarea
        </Button>
      </div>
    </div>
  );
}
