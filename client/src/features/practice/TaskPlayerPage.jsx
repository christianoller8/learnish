import { useEffect, useMemo, useRef, useState } from 'react';
import { useRoute } from 'wouter';
import { AnimatedNumber, Banner, Button, Coin, ConfirmDialog, EmptyState, Icon, Pill, Skeleton } from '../../design/index.js';
import { errorMessage, ApiError } from '../../lib/api/errors.js';
import { navigate } from '../../lib/router/hashLocation.js';
import { useQueryParams } from '../../lib/router/useQueryParams.js';
import { useGamification } from '../../lib/query/hooks.js';
import { plural } from '../../lib/utils/plural.js';
import { useSkeletonGate } from '../../lib/utils/useSkeletonGate.js';
import { chipState } from './answerState.js';
import { useAlbum, useTask, useTaskList } from './hooks.js';
import { safeReturn } from './returnTo.js';
import { PAPER_LABEL, paperOfType, routeForTask, typeLabel } from './taskMeta.js';
import { useTaskPlay } from './useTaskPlay.js';
import { FlagDialog } from './player/FlagDialog.jsx';
import { Navigator } from './player/Navigator.jsx';
import { PlayerHeader } from './player/PlayerHeader.jsx';
import { Results } from './player/Results.jsx';
import { TaskBody } from './player/TaskBody.jsx';
import { useQuestionKeys } from './player/useQuestionKeys.js';
import styles from './TaskPlayerPage.module.css';

const MODES = ['practice', 'review', 'minitest'];

/** XP total in the player header; it is also where the "+N XP" chip flies to in the focus layout. */
function XpBadge() {
  const gamification = useGamification();
  const total = gamification.data?.xp?.total;
  if (total == null) return null;
  return (
    <span className={styles.xp} data-xp-target aria-label={`${total} XP en total`}>
      <Coin size={20} />
      <AnimatedNumber value={total} className="t-num" />
    </span>
  );
}

/** Marks an AI generated task: not reviewed (or flagged by the learner) and outside the statistics. */
export function GeneratedPill({ generated }) {
  const flagged = generated?.status === 'flagged';
  return (
    <span className={styles.generated} data-generated>
      <Pill kind={flagged ? 'progress' : 'new'}>
        <Icon name="sparkles" size={14} />
        {flagged ? 'Marcado' : 'Generado por IA · sin revisar'}
      </Pill>
    </span>
  );
}

/** The player proper: header, body, confirmations, results. Remounted per task and mode. */
function Player({ task, progress, mode, returnTo, origin = 'content', generated = null }) {
  const play = useTaskPlay({ task, mode });
  const { questions, state } = play;
  const album = useAlbum();
  const siblings = useTaskList({ type: task.type }, { enabled: mode !== 'minitest' });
  const [confirmEmpty, setConfirmEmpty] = useState(false);
  const [confirmExit, setConfirmExit] = useState(false);
  const [flagTarget, setFlagTarget] = useState(null);
  const [finished, setFinished] = useState(null);
  const headingRef = useRef(null);

  const info = typeLabel(task.type);
  const paper = paperOfType(task.type);
  const componentId = useMemo(() => albumComponent(album.data, task.type) ?? defaultComponent(task.type), [task.type, album.data]);
  const crumbs = task.type === 'drill' ? 'Teoría / Mini-test' : `Práctica / ${PAPER_LABEL[paper]} / ${info.part}`;

  useEffect(() => {
    if (finished) {
      window.scrollTo(0, 0);
      headingRef.current?.focus?.();
    }
  }, [finished]);

  useQuestionKeys({
    enabled: !finished,
    questions,
    current: state.current,
    results: state.results,
    onPick: (id, choice) => play.setAnswer(id, { choice }),
    onMove: play.setCurrent,
  });

  const check = () => {
    if (play.emptyBlanks > 0) setConfirmEmpty(true);
    else play.submitPending();
  };

  const exit = () => navigate(returnTo);
  const requestExit = () => {
    const touched = Object.keys(state.answers).length > 0 || Object.keys(state.results).length > 0;
    if (touched && !finished) setConfirmExit(true);
    else exit();
  };

  const finish = async () => {
    // The album page is frozen at this moment: the sticker flies into its slot, so the slot must still be empty.
    const albumPage = album.data?.pages.find((p) => p.id === task.type) ?? null;
    try {
      const data = await play.finish();
      setFinished({ ...data, albumPage });
    } catch {
      /* the mutation already toasted the error */
    }
  };

  const ctx = {
    task,
    questions,
    answers: state.answers,
    results: state.results,
    xp: play.xp,
    current: state.current,
    setCurrent: play.setCurrent,
    setAnswer: play.setAnswer,
    requestCheck: check,
    readOnly: play.submitting,
    showFeedback: true,
    canExplain: true,
    component: componentId,
    acceptingId: play.acceptingId,
    onAccept: play.accept,
    onFlag: (result) => setFlagTarget({ taskId: task.id, questionId: result.questionId, response: state.answers[result.questionId]?.text }),
    mode: /** @type {'practice'|'review'} */ (mode === 'review' ? 'review' : 'practice'),
  };

  if (finished) {
    const next = siblings.data?.items.find((t, index, list) => list[index - 1]?.id === task.id) ?? null;
    const wrongCount = questions.filter((q) => !state.results[q.id]?.correct).length;
    const best = progress?.bestScore != null ? { score: progress.bestScore, max: progress.maxScore } : null;
    return (
      <>
        <Results
          summary={play.summary}
          rewards={finished.rewards}
          albumPage={finished.albumPage}
          component={componentId}
          taskPart={task.type === 'drill' ? 'Teoría' : info.part}
          stickerWon={Boolean(finished.rewards?.sticker)}
          generated={origin === 'generated'}
          mode={mode}
          questions={questions}
          results={state.results}
          optionTextsOf={(id) => task.questions.find((q) => q.id === id)?.options}
          best={best}
          actions={
            <>
              {wrongCount > 0 && mode !== 'minitest' && (
                <Button variant="secondary" icon="repeat" href={routeForTask(task.type, task.id, { mode: 'review', return: returnTo })}>
                  Repasar {plural(wrongCount, 'fallo', 'fallos')}
                </Button>
              )}
              {next && mode !== 'minitest' && (
                <Button variant="primary" iconAfter="arrow-right" href={routeForTask(next.type, next.id)}>
                  Siguiente tarea
                </Button>
              )}
              <Button variant={next && mode !== 'minitest' ? 'ghost' : 'primary'} href={returnTo}>
                {mode === 'minitest' ? 'Volver a la ficha' : 'Volver a Práctica'}
              </Button>
            </>
          }
        />
      </>
    );
  }

  const items = questions.map((q) => ({ key: q.id, label: q.n, state: chipState(q, state.answers[q.id], state.results[q.id]) }));
  const answeredCount = questions.filter((q) => state.results[q.id]).length;

  return (
    <div className={styles.root}>
      <PlayerHeader
        onExit={requestExit}
        crumbs={crumbs}
        title={task.title}
        titleLang="en"
        navigator={<Navigator items={items} current={state.current} onSelect={play.setCurrent} label={task.type === 'rue.p6' ? 'Huecos' : 'Preguntas'} />}
        right={
          <>
            {origin === 'generated' && <GeneratedPill generated={generated} />}
            <span className={styles.progress} aria-live="polite">
              {answeredCount} de {questions.length}
            </span>
            {play.gradedAll ? (
              <Button variant="primary" icon="check" loading={play.finishing} onClick={finish}>
                Ver resultados
              </Button>
            ) : play.hasPending && questions.some((q) => q.format !== 'choice') ? (
              <Button variant="primary" loading={play.submitting} onClick={check}>
                Comprobar
              </Button>
            ) : null}
            <XpBadge />
          </>
        }
      />
      <TaskBody ctx={ctx} />
      <ConfirmDialog
        open={confirmEmpty}
        title={`Tienes ${plural(play.emptyBlanks, 'hueco', 'huecos')} sin responder`}
        text="Contarán como fallo y ya no podrás volver a puntuar en ellos. ¿Quieres comprobar ahora?"
        confirmLabel="Comprobar de todos modos"
        cancelLabel="Seguir respondiendo"
        onCancel={() => setConfirmEmpty(false)}
        onConfirm={() => {
          setConfirmEmpty(false);
          play.submitPending();
        }}
      />
      <ConfirmDialog
        open={confirmExit}
        title="¿Salir de la tarea?"
        text="Lo que no hayas comprobado seguirá como nuevo. Sin terminarla no ganarás su cromo ni la XP de tarea."
        confirmLabel="Salir"
        cancelLabel="Seguir aquí"
        danger
        onCancel={() => setConfirmExit(false)}
        onConfirm={() => {
          setConfirmExit(false);
          exit();
        }}
      />
      <FlagDialog target={flagTarget} onClose={() => setFlagTarget(null)} />
    </div>
  );
}

/** Component of a task type from the album (the UI never deduces it from the type). */
function albumComponent(album, type) {
  return album?.pages.find((p) => p.id === type)?.component ?? null;
}
/** Fallback while the album loads. */
function defaultComponent(type) {
  if (type.startsWith('listening')) return 'listening';
  if (type === 'rue.p1' || type === 'rue.p5' || type === 'rue.p6' || type === 'rue.p7') return 'reading';
  return 'use-of-english';
}

/** `/practice/task/:taskId?mode=practice|review|minitest&return=`: the task player (focus layout). */
export default function TaskPlayerPage() {
  const [, route] = useRoute('/practice/task/:taskId');
  const taskId = route?.taskId ?? '';
  const [params] = useQueryParams();
  const mode = MODES.includes(params.get('mode') ?? '') ? /** @type {'practice'|'review'|'minitest'} */ (params.get('mode')) : 'practice';
  const query = useTask(taskId);
  const showSkeleton = useSkeletonGate(query.isPending);
  const task = query.data?.task;
  const fallback = task?.type === 'drill' ? '/theory' : task ? `/practice?paper=${paperOfType(task.type)}` : '/practice';
  const returnTo = safeReturn(params.get('return'), fallback);

  if (query.isError) {
    const notFound = query.error instanceof ApiError && query.error.status === 404;
    return (
      <div className={styles.centered}>
        {notFound ? (
          <EmptyState icon="search" title="No encuentro esta tarea" text="Puede que se haya movido o que el enlace esté mal." action={<Button href="/practice">Ir a Práctica</Button>} />
        ) : (
          <Banner kind="error" title="No he podido abrir la tarea" action={<Button size="sm" onClick={() => query.refetch()}>Reintentar</Button>}>
            {errorMessage(query.error)}
          </Banner>
        )}
      </div>
    );
  }
  if (!task) {
    return (
      <div className={styles.centered} aria-busy="true">
        {showSkeleton && (
          <div className={styles.skeletons} aria-hidden="true">
            <Skeleton height={28} width="40%" />
            <Skeleton height={220} />
          </div>
        )}
      </div>
    );
  }
  return <Player key={`${task.id}:${mode}`} task={task} progress={query.data.progress} mode={mode} returnTo={returnTo} origin={query.data.origin} generated={query.data.generated} />;
}
