import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { useRoute } from 'wouter';
import { Banner, Button, EmptyState, Skeleton } from '../../design/index.js';
import { useApi } from '../../lib/api/ApiProvider.jsx';
import { ApiError, errorMessage } from '../../lib/api/errors.js';
import { qk } from '../../lib/query/keys.js';
import { useRewardingMutation } from '../../lib/query/useRewardingMutation.js';
import { navigate } from '../../lib/router/hashLocation.js';
import { toast } from '../../lib/toast/store.js';
import { useSkeletonGate } from '../../lib/utils/useSkeletonGate.js';
import { holdForExam, releaseForExam } from './examHold.js';
import { useExam, useExamSession, useExamTasks } from './hooks.js';
import { examTasksOf, paperOrder } from './logic.js';
import { ObjectivePaperRun } from './runner/ObjectivePaperRun.jsx';
import { PaperDone } from './runner/PaperDone.jsx';
import { PaperIntro } from './runner/PaperIntro.jsx';
import { SpeakingPaperRun } from './runner/SpeakingPaperRun.jsx';
import { WritingPaperRun } from './runner/WritingPaperRun.jsx';
import styles from './ExamRunnerPage.module.css';

/** Loads the tasks of the running paper and draws the right runner for it. */
function PaperRunner({ session, paper, exam, onSubmit, onAbandon }) {
  const ids = examTasksOf(exam, paper.paper, paper.part2TaskId);
  const tasks = useExamTasks(ids);
  const showSkeleton = useSkeletonGate(!tasks.data && !tasks.error);
  if (tasks.error) {
    return (
      <div className={styles.centered}>
        <Banner kind="error" title="No he podido cargar las pruebas del paper" action={<Button size="sm" onClick={tasks.refetch}>Reintentar</Button>}>
          {errorMessage(tasks.error)}
        </Banner>
      </div>
    );
  }
  if (!tasks.data) {
    return (
      <div className={styles.centered} aria-busy="true">
        {showSkeleton && <Skeleton height={260} />}
      </div>
    );
  }
  const props = { session, paper, tasks: tasks.data, examTitle: exam.title, onSubmit, onAbandon };
  if (paper.paper === 'writing') return <WritingPaperRun {...props} />;
  if (paper.paper === 'speaking') return <SpeakingPaperRun {...props} />;
  return <ObjectivePaperRun {...props} />;
}

/** A paper the server may still be counting down: it must be settled before the resume screen shows. */
const isCounting = (session) => {
  const current = session.papers.find((p) => p.paper === session.currentPaper);
  return current?.status === 'in_progress' && current.timer.running === true;
};

/**
 * The mock exam in progress. Celebrations are held while it runs and released with the final report (§0.2).
 * Papers go in fixed order; a paper that was running when the app closed comes back paused and is resumed here.
 */
function Runner({ initial, exam }) {
  const api = useApi();
  const queryClient = useQueryClient();
  const [session, setSession] = useState(initial);
  const [startedPaper, setStartedPaper] = useState(null);
  const [done, setDone] = useState(null);
  const [starting, setStarting] = useState(false);
  // A runner that mounts on a paper the server still counts (reload, remount) settles it once, so the intro never charges time.
  const [settling, setSettling] = useState(() => isCounting(initial));
  const settleStarted = useRef(false);
  useEffect(() => {
    if (!settling || settleStarted.current) return;
    settleStarted.current = true;
    api
      .examTimer(initial.id, 'settle')
      .then(({ timer }) => setSession((prev) => ({ ...prev, papers: prev.papers.map((p) => (p.paper === prev.currentPaper ? { ...p, timer } : p)) })))
      .catch(() => {
        /* the intro then shows the last known time; the heartbeat settles up to its last beat anyway */
      })
      .finally(() => setSettling(false));
  }, [api, initial.id, settling]);

  // Hold the celebrations while the exam runs; the report releases them. Leaving elsewhere releases them too.
  useEffect(() => {
    holdForExam(session.id);
    return () => {
      if (!window.location.hash.includes('/report')) releaseForExam(session.id);
    };
  }, [session.id]);

  const goToReport = (id) => navigate(`/exams/session/${id}/report`, { replace: true });
  useEffect(() => {
    if (session.status === 'completed' && !done) goToReport(session.id);
  }, [session.status, session.id, done]);

  const submit = useRewardingMutation((paperId) => api.submitExamPaper(session.id, paperId), {
    extraInvalidate: [qk.exams.all, qk.examSessions.all],
    onSuccess: (data, paperId) => {
      setSession(data.session);
      setDone({ paper: paperId, result: data.paperResult, completed: data.session.status === 'completed' });
      setStartedPaper(null);
      window.scrollTo(0, 0);
    },
  });

  const abandon = async () => {
    try {
      await api.abandonExamSession(session.id);
      queryClient.invalidateQueries({ queryKey: qk.exams.all });
      queryClient.invalidateQueries({ queryKey: qk.examSessions.all });
      releaseForExam(session.id);
      navigate('/exams', { replace: true });
    } catch (error) {
      toast({ kind: 'error', title: 'No he podido abandonar el simulacro', body: errorMessage(error), key: 'exam-abandon' });
    }
  };

  const start = async (paperId, options) => {
    setStarting(true);
    try {
      const data = await api.startExamPaper(session.id, paperId, paperId === 'writing' ? options : undefined);
      setSession(data.session);
      setStartedPaper(paperId);
      setDone(null);
      window.scrollTo(0, 0);
    } catch (error) {
      toast({ kind: 'error', title: 'No he podido empezar el paper', body: errorMessage(error), key: 'exam-paper-start' });
    } finally {
      setStarting(false);
    }
  };

  if (settling) return <div className={styles.centered} aria-busy="true" />;

  if (session.status === 'abandoned') {
    return (
      <div className={styles.centered}>
        <EmptyState icon="stopwatch" title="Este simulacro se abandonó" text="Empieza uno nuevo cuando quieras." action={<Button variant="primary" href="/exams">Ir a Simulacros</Button>} />
      </div>
    );
  }

  if (done) {
    const next = done.completed ? null : session.currentPaper;
    return <PaperDone paper={done.paper} result={done.result} next={next} onNext={() => (done.completed ? goToReport(session.id) : setDone(null))} />;
  }

  const paper = session.papers.find((p) => p.paper === session.currentPaper);
  if (!paper) return null;
  const config = exam.papers.find((p) => p.paper === paper.paper);
  const running = paper.status === 'in_progress' && startedPaper === paper.paper;

  if (!running) {
    return (
      <PaperIntro
        key={paper.paper}
        paper={paper}
        config={config}
        resuming={paper.status === 'in_progress'}
        busy={starting}
        examTitle={exam.title}
        order={paperOrder.indexOf(paper.paper) + 1}
        onStart={(options) => start(paper.paper, options)}
      />
    );
  }

  return (
    <PaperRunner
      key={paper.paper}
      session={session}
      paper={paper}
      exam={exam}
      onSubmit={(paperId) => submit.mutateAsync(typeof paperId === 'string' ? paperId : paper.paper)}
      onAbandon={abandon}
    />
  );
}

/** `/exams/session/:sessionId`: a mock exam in progress (focus layout). */
export default function ExamRunnerPage() {
  const [, route] = useRoute('/exams/session/:sessionId');
  const id = Number(route?.sessionId);
  // Once loaded the session is the runner's: invalidations must not read it again (the server settles timers on read).
  const session = useExamSession(Number.isInteger(id) ? id : null, { loadOnce: true });
  const exam = useExam(session.data?.session.examId);
  const showSkeleton = useSkeletonGate(session.isPending || exam.isPending);
  const error = session.error ?? exam.error;

  if (error) {
    const missing = error instanceof ApiError && error.status === 404;
    return (
      <div className={styles.centered}>
        {missing ? (
          <EmptyState icon="search" title="No encuentro este simulacro" action={<Button href="/exams">Ir a Simulacros</Button>} />
        ) : (
          <Banner kind="error" title="No he podido abrir el simulacro" action={<Button size="sm" onClick={() => { session.refetch(); exam.refetch(); }}>Reintentar</Button>}>
            {errorMessage(error)}
          </Banner>
        )}
      </div>
    );
  }
  if (!session.data || !exam.data) {
    return (
      <div className={styles.centered} aria-busy="true">
        {showSkeleton && <Skeleton height={260} />}
      </div>
    );
  }
  return <Runner key={id} initial={session.data.session} exam={exam.data.exam} />;
}
