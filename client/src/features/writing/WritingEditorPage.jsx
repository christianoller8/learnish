import { useEffect, useMemo, useRef, useState } from 'react';
import { useRoute } from 'wouter';
import { Banner, Button, ConfirmDialog, EmptyState, Icon, Skeleton } from '../../design/index.js';
import { useApi } from '../../lib/api/ApiProvider.jsx';
import { ApiError, errorMessage } from '../../lib/api/errors.js';
import { qk } from '../../lib/query/keys.js';
import { useRewardingMutation } from '../../lib/query/useRewardingMutation.js';
import { navigate } from '../../lib/router/hashLocation.js';
import { toast } from '../../lib/toast/store.js';
import { formatAgo } from '../../lib/utils/format.js';
import { useSkeletonGate } from '../../lib/utils/useSkeletonGate.js';
import { countWords } from '../../lib/utils/words.js';
import { useTask } from '../practice/hooks.js';
import { EXAM_INPUT_PROPS } from '../practice/player/Gap.jsx';
import { PlayerHeader } from '../practice/player/PlayerHeader.jsx';
import { useOpenDraft } from './hooks.js';
import { useDraftEditor } from './useDraftEditor.js';
import { wordStatus } from './wordStatus.js';
import styles from './WritingEditorPage.module.css';

const GENRE_LABEL = { essay: 'Essay', article: 'Article', email: 'Email', letter: 'Letter', report: 'Report', review: 'Review' };
const REGISTER_LABEL = { formal: 'Formal', neutral: 'Neutral', informal: 'Informal' };

/** "Guardado hace 5 s", "Guardando…", "Sin servidor: copia local"… Ticks every 5 s to keep "hace" fresh. */
export function SaveStatus({ status }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 5000);
    return () => clearInterval(timer);
  }, []);
  const map = {
    saving: ['Guardando…', 'loader'],
    dirty: ['Cambios sin guardar', 'clock'],
    offline: ['Sin servidor: copia local', 'plug'],
    stale: ['Conflicto con otra pestaña', 'alert'],
    error: ['No se ha podido guardar', 'alert'],
  };
  let entry = map[status.kind];
  if (status.kind === 'saved') entry = [`Guardado ${formatAgo(now - status.at)}`, 'check'];
  if (!entry) return <span className={styles.save} />;
  return (
    <span className={`${styles.save} ${styles[`save_${status.kind}`] ?? ''}`} role="status">
      <Icon name={entry[1]} size={16} />
      {entry[0]}
    </span>
  );
}

/** Pill with the live count; the screen reader hears it only when the range is crossed. */
export function WordCount({ status }) {
  const last = useRef(status.state);
  const [announce, setAnnounce] = useState('');
  useEffect(() => {
    if (last.current === status.state) return;
    last.current = status.state;
    const text = { in: 'Ya estás dentro del rango de palabras.', above: 'Te has pasado del rango de palabras.', below: 'Vuelves a estar por debajo del rango.' }[status.state] ?? '';
    setAnnounce(text);
  }, [status.state]);
  return (
    <>
      <span className={`${styles.words} ${styles[`words_${status.state}`]}`}>
        {status.state === 'in' && <Icon name="check" size={16} />}
        {(status.state === 'below' || status.state === 'above') && <Icon name="alert" size={16} />}
        <span className="num">{status.message}</span>
      </span>
      <span className="sr-only" role="status">
        {announce}
      </span>
    </>
  );
}

/** The statement of the task (essay with its two notes, or the Part 2 situation). */
export function TaskPanel({ task }) {
  const isEssay = task.type === 'writing.p1';
  return (
    <section className={styles.task} aria-labelledby="task-heading">
      <h2 id="task-heading" className="sr-only">
        Enunciado
      </h2>
      <p className={styles.rubric} lang="en">
        {task.context}
      </p>
      {isEssay && (
        <>
          <p className={styles.question} lang="en">
            {task.question}
          </p>
          <p className={styles.notesTitle} lang="en">
            Write about:
          </p>
          <ol className={styles.notes} lang="en">
            {task.notes.map((note) => (
              <li key={note}>{note}</li>
            ))}
            <li>(your own idea)</li>
          </ol>
        </>
      )}
      <p className={styles.chips}>
        <span className={styles.chip}>
          Lector: <b lang="en">{task.targetReader}</b>
        </span>
        <span className={styles.chip}>
          Registro: <b>{REGISTER_LABEL[task.register] ?? task.register}</b>
        </span>
        <span className={styles.chip}>
          Género: <b lang="en">{GENRE_LABEL[task.genre] ?? task.genre}</b>
        </span>
      </p>
    </section>
  );
}

function Editor({ task, draft }) {
  const api = useApi();
  const range = task.wordRange ?? [140, 190];
  const { text, setText, status, flush, flushAndGet, resolveStale, clearBackup } = useDraftEditor({ taskId: task.id, draft });
  const [confirmRange, setConfirmRange] = useState(false);
  const [confirmExit, setConfirmExit] = useState(false);
  const [submitStale, setSubmitStale] = useState(false);
  const [resolving, setResolving] = useState(false);
  const [checked, setChecked] = useState(() => new Set());
  const count = useMemo(() => countWords(text), [text]);
  const wc = wordStatus(count, range);
  const stale = status.kind === 'stale' || submitStale;

  const submit = useRewardingMutation(
    async () => {
      const current = await flushAndGet();
      if (!current) throw new ApiError(409, 'CONFLICT', 'Escribe algo antes de entregar.');
      const data = await api.submitWriting(current.id, { version: current.version });
      return { ...data, draftId: current.id };
    },
    {
      extraInvalidate: [qk.writing.all, qk.tasks.all, qk.catalog],
      onSuccess: (data) => {
        clearBackup();
        navigate(`/writing/submission/${data.draftId}`, { replace: true });
      },
      onError: (error) => {
        if (error?.code === 'STALE_DRAFT') setSubmitStale(true);
        else toast({ kind: 'error', title: 'No he podido entregar', body: errorMessage(error), key: 'writing-submit' });
      },
    },
  );

  const requestSubmit = () => {
    if (count === 0) return;
    if (wc.state === 'in') submit.mutate();
    else setConfirmRange(true);
  };
  const requestExit = () => {
    if (status.kind === 'offline' || status.kind === 'error') setConfirmExit(true);
    else {
      flush();
      navigate('/writing');
    }
  };
  const resolve = async (keep) => {
    setResolving(true);
    try {
      await resolveStale(keep);
      setSubmitStale(false);
    } catch (error) {
      toast({ kind: 'error', title: 'No he podido resolver el conflicto', body: errorMessage(error), key: 'writing-stale' });
    } finally {
      setResolving(false);
    }
  };

  const part = task.type === 'writing.p1' ? 'Part 1' : 'Part 2';
  return (
    <div className={styles.root}>
      <PlayerHeader onExit={requestExit} crumbs={`Writing / ${part}`} title={task.title} titleLang="en" right={<SaveStatus status={status} />} />
      <div className={styles.layout}>
        <div className={styles.main}>
          <TaskPanel task={task} />
          {stale && (
            <Banner
              kind="warning"
              title="Este borrador se ha cambiado en otra pestaña"
              action={
                <span className={styles.bannerActions}>
                  <Button size="sm" variant="secondary" loading={resolving} onClick={() => resolve('mine')}>
                    Mantener mi texto
                  </Button>
                  <Button size="sm" variant="ghost" disabled={resolving} onClick={() => resolve('saved')}>
                    Usar el guardado
                  </Button>
                </span>
              }
            >
              Elige qué versión conservar para seguir guardando.
            </Banner>
          )}
          {status.kind === 'offline' && (
            <Banner kind="warning" title="No hay conexión con el servidor">
              Tu texto está a salvo en este navegador y se guardará solo cuando vuelva la conexión.
            </Banner>
          )}
          <label htmlFor="writing-text" className="sr-only">
            Tu texto
          </label>
          <textarea
            id="writing-text"
            className={styles.editor}
            lang="en"
            value={text}
            placeholder="Start writing here…"
            onChange={(event) => setText(event.target.value)}
            onBlur={() => flush()}
            {...EXAM_INPUT_PROPS}
          />
        </div>
        <aside className={styles.side} aria-label="Ayudas de escritura">
          <div className={styles.sideTop}>
            <WordCount status={wc} />
            <span className={styles.range}>
              Rango oficial: {range[0]}–{range[1]} palabras
            </span>
          </div>
          <Button variant="primary" size="lg" block loading={submit.isPending} disabled={count === 0 || stale} onClick={requestSubmit}>
            Entregar
          </Button>
          {task.checklistEs?.length > 0 && (
            <section aria-labelledby="checklist-title">
              <h3 id="checklist-title" className="t-h4">
                Lista de comprobación
              </h3>
              <ul className={styles.checklist}>
                {task.checklistEs.map((item, index) => (
                  <li key={item}>
                    <label>
                      <input
                        type="checkbox"
                        checked={checked.has(index)}
                        onChange={() =>
                          setChecked((prev) => {
                            const next = new Set(prev);
                            if (next.has(index)) next.delete(index);
                            else next.add(index);
                            return next;
                          })
                        }
                      />
                      <span>{item}</span>
                    </label>
                  </li>
                ))}
              </ul>
            </section>
          )}
          {task.usefulLanguage?.length > 0 && (
            <section aria-labelledby="useful-title">
              <h3 id="useful-title" className="t-h4">
                Lenguaje útil
              </h3>
              <ul className={styles.useful} lang="en">
                {task.usefulLanguage.map((phrase) => (
                  <li key={phrase}>{phrase}</li>
                ))}
              </ul>
            </section>
          )}
        </aside>
      </div>
      <ConfirmDialog
        open={confirmRange}
        title={wc.state === 'above' ? 'Te has pasado del rango' : 'Tu texto es corto'}
        text={`Tienes ${wc.message}. El examen pide entre ${range[0]} y ${range[1]} palabras. ¿Entregar de todos modos?`}
        confirmLabel="Entregar"
        cancelLabel="Seguir escribiendo"
        onCancel={() => setConfirmRange(false)}
        onConfirm={() => {
          setConfirmRange(false);
          submit.mutate();
        }}
      />
      <ConfirmDialog
        open={confirmExit}
        title="Tu texto solo está en este navegador"
        text="No hay conexión con el servidor. Si sales, lo recuperarás al volver a esta tarea desde este mismo navegador."
        confirmLabel="Salir"
        cancelLabel="Quedarme"
        onCancel={() => setConfirmExit(false)}
        onConfirm={() => navigate('/writing')}
      />
    </div>
  );
}

/** `/writing/task/:taskId`: the Writing editor (focus layout). */
export default function WritingEditorPage() {
  const [, route] = useRoute('/writing/task/:taskId');
  const taskId = route?.taskId ?? '';
  const task = useTask(taskId);
  const draft = useOpenDraft(taskId);
  const showSkeleton = useSkeletonGate(task.isPending || draft.isPending);
  const error = task.error ?? draft.error;

  if (error) {
    const missing = error instanceof ApiError && error.status === 404;
    return (
      <div className={styles.centered}>
        {missing ? (
          <EmptyState icon="search" title="No encuentro esta tarea" action={<Button href="/writing">Ir a Writing</Button>} />
        ) : (
          <Banner kind="error" title="No he podido abrir el editor" action={<Button size="sm" onClick={() => { task.refetch(); draft.refetch(); }}>Reintentar</Button>}>
            {errorMessage(error)}
          </Banner>
        )}
      </div>
    );
  }
  if (!task.data || draft.data === undefined) {
    return (
      <div className={styles.centered} aria-busy="true">
        {showSkeleton && (
          <div className={styles.skeletons} aria-hidden="true">
            <Skeleton height={28} width="40%" />
            <Skeleton height={320} />
          </div>
        )}
      </div>
    );
  }
  return <Editor key={task.data.task.id} task={task.data.task} draft={draft.data} />;
}
