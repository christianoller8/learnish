import { useCallback, useMemo, useState } from 'react';
import { Banner, Button, Icon, Sheet } from '../../../design/index.js';
import { cx } from '../../../lib/utils/cx.js';
import { useMediaQuery } from '../../../lib/utils/useMediaQuery.js';
import { isAnswered } from '../../practice/answerState.js';
import { Navigator } from '../../practice/player/Navigator.jsx';
import { TaskBody } from '../../practice/player/TaskBody.jsx';
import { useQuestionKeys } from '../../practice/player/useQuestionKeys.js';
import { buildQuestions } from '../../practice/answerState.js';
import { VoiceNotice } from '../../listening/AudioPlayer.jsx';
import { buildExamAudioPlan, describeSubmit, flattenQuestions, unansweredCount } from '../logic.js';
import { PaperFrame } from './PaperFrame.jsx';
import { useExamAnswers } from './useExamAnswers.js';
import { useExamAudio } from './useExamAudio.js';
import styles from './ObjectivePaperRun.module.css';

const partOf = (task) => (task.type === 'drill' ? 0 : Number(task.type.split('.p')[1]));

/** Listening status line: which part and pass is playing, or why there is no sound. */
function AudioStatus({ audio }) {
  const { status, segment, voices } = audio;
  if (status === 'unavailable') return <VoiceNotice voices={voices} quiet />;
  const text =
    status === 'playing' ? `Escuchando: ${segment?.label}` : status === 'gap' ? `Pausa entre escuchas · ${segment?.label}` : status === 'done' ? 'El audio ha terminado. Revisa tus respuestas.' : status === 'error' ? 'No se ha podido reproducir el audio.' : 'Preparando el audio…';
  return (
    <p className={cx(styles.audio, status === 'playing' && styles.audioOn)} role="status">
      <Icon name={status === 'done' ? 'check-circle' : 'headphones'} size={18} />
      {text}
    </p>
  );
}

/** Question shortcuts (1-9, A-H, arrows, F): off while the clock is stopped or the paper is being handed in. */
function QuestionShortcuts({ enabled, questions, current, onPick, onMove, onMark }) {
  useQuestionKeys({ enabled, questions, current, results: {}, onPick, onMove, onMark });
  return null;
}

/**
 * Reading and Use of English (7 parts, 52 questions) or Listening (4 parts, 30) in the mock exam: no feedback,
 * answers saved as you go, a navigator over every question grouped by part, "marcar pregunta" kept locally and,
 * in Listening, audio that plays by itself (twice, with no controls).
 *
 * @param {{ session: any, paper: any, tasks: any[], examTitle: string, onSubmit: (paper: string) => Promise<void>, onAbandon: () => void }} props
 */
export function ObjectivePaperRun({ session, paper, tasks, examTitle, onSubmit, onAbandon }) {
  const isListening = paper.paper === 'listening';
  const narrow = useMediaQuery('(max-width: 1023px)');
  const { answers, setAnswer, flush, offline } = useExamAnswers({ sessionId: session.id, initial: session.answers });
  const flat = useMemo(() => flattenQuestions(tasks), [tasks]);
  const [partIndex, setPartIndex] = useState(0);
  const [current, setCurrent] = useState(0);
  const [flagged, setFlagged] = useState(() => new Set());
  const [sheet, setSheet] = useState(false);
  const [paused, setPaused] = useState(false);
  const plan = useMemo(() => (isListening ? buildExamAudioPlan(tasks) : []), [isListening, tasks]);
  const onSegment = useCallback((segment) => {
    setPartIndex(segment.taskIndex);
    setCurrent(0);
  }, []);
  const audio = useExamAudio({ plan, enabled: isListening && !paused, onSegment });

  const task = tasks[partIndex];
  const partQuestions = useMemo(() => buildQuestions(task), [task]);
  const globalIndex = flat.findIndex((q) => q.taskIndex === partIndex && q.indexInTask === current);

  const goTo = (index) => {
    const q = flat[index];
    if (!q) return;
    setPartIndex(q.taskIndex);
    setCurrent(q.indexInTask);
    setSheet(false);
  };
  const toggleFlag = useCallback(
    (questionId) =>
      setFlagged((prev) => {
        const next = new Set(prev);
        if (next.has(questionId)) next.delete(questionId);
        else next.add(questionId);
        return next;
      }),
    [],
  );
  const nextPart = () => {
    if (partIndex < tasks.length - 1) {
      setPartIndex(partIndex + 1);
      setCurrent(0);
    }
  };

  const navItems = flat.map((q) => ({
    key: q.id,
    label: q.display,
    state: isAnswered(answers[q.id]) ? 'answered' : 'empty',
    flagged: flagged.has(q.id),
    groupStart: q.groupStart && q.display !== 1,
  }));
  const navigator = <Navigator items={navItems} current={Math.max(0, globalIndex)} onSelect={goTo} label="Preguntas del paper" />;
  const currentQuestion = partQuestions[current];

  const ctx = {
    task,
    questions: partQuestions,
    answers,
    results: {},
    xp: {},
    current,
    setCurrent,
    setAnswer: (id, response) => setAnswer(id, response),
    requestCheck: nextPart,
    readOnly: false,
    showFeedback: false,
    mode: /** @type {'exam'} */ ('exam'),
    flagged,
    component: undefined,
  };

  return (
    <PaperFrame
      session={session}
      paper={paper}
      examTitle={examTitle}
      label={`${isListening ? 'Listening' : 'Reading and Use of English'} · Part ${partOf(task)}`}
      navigator={narrow ? null : navigator}
      onPausedChange={setPaused}
      extras={
        <>
          {narrow && (
            <Button variant="secondary" size="sm" icon="grid" onClick={() => setSheet(true)}>
              Preguntas
            </Button>
          )}
          <Button
            variant={currentQuestion && flagged.has(currentQuestion.id) ? 'primary' : 'ghost'}
            size="sm"
            icon="flag"
            aria-pressed={Boolean(currentQuestion && flagged.has(currentQuestion.id))}
            onClick={() => currentQuestion && toggleFlag(currentQuestion.id)}
          >
            Marcar
          </Button>
        </>
      }
      describe={(remainingMs) => describeSubmit({ unanswered: unansweredCount(flat, answers), remainingMs })}
      onSubmit={async () => {
        try {
          await flush();
        } catch {
          // The answers stay in memory; the paper is still handed in with what the server has.
        }
        await onSubmit(paper.paper);
      }}
      onAbandon={onAbandon}
    >
      {({ paused: framePaused, busy }) => (
        <>
          <QuestionShortcuts enabled={!framePaused && !busy} questions={partQuestions} current={current} onPick={(id, choice) => setAnswer(id, { choice })} onMove={setCurrent} onMark={toggleFlag} />
          {offline && (
            <div className={styles.banner}>
              <Banner kind="warning" title="No consigo guardar tus respuestas">
                Sigue contestando: se reintenta cada pocos segundos y al entregar se envían todas.
              </Banner>
            </div>
          )}
          {isListening && (
            <div className={styles.audioBar}>
              <AudioStatus audio={audio} />
            </div>
          )}
          <div className={styles.parts} role="group" aria-label="Partes del paper">
            {tasks.map((t, index) => (
              <button key={t.id} type="button" className={styles.part} aria-current={index === partIndex ? 'true' : undefined} onClick={() => { setPartIndex(index); setCurrent(0); }}>
                Part {partOf(t)}
              </button>
            ))}
          </div>
          <TaskBody ctx={ctx} />
          <div className={styles.footer}>
            <Button variant="ghost" icon="arrow-left" disabled={partIndex === 0} onClick={() => { setPartIndex(partIndex - 1); setCurrent(0); }}>
              Parte anterior
            </Button>
            <Button variant="secondary" iconAfter="arrow-right" disabled={partIndex === tasks.length - 1} onClick={nextPart}>
              Parte siguiente
            </Button>
          </div>
          <Sheet open={sheet} onClose={() => setSheet(false)} title="Preguntas">
            {navigator}
          </Sheet>
        </>
      )}
    </PaperFrame>
  );
}

