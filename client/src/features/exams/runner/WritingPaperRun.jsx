import { useQueries } from '@tanstack/react-query';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Banner, Button, SegmentedControl, Skeleton } from '../../../design/index.js';
import { useApi } from '../../../lib/api/ApiProvider.jsx';
import { errorMessage } from '../../../lib/api/errors.js';
import { countWords } from '../../../lib/utils/words.js';
import { EXAM_INPUT_PROPS } from '../../practice/player/Gap.jsx';
import { SaveStatus, TaskPanel, WordCount } from '../../writing/WritingEditorPage.jsx';
import { useDraftEditor } from '../../writing/useDraftEditor.js';
import { wordStatus } from '../../writing/wordStatus.js';
import { secondsLeftText } from '../logic.js';
import { PaperFrame } from './PaperFrame.jsx';
import styles from './WritingPaperRun.module.css';

/** Drafts of this session for each Writing task (created by the server when the paper starts). */
function useExamDrafts(tasks, sessionId) {
  const api = useApi();
  const results = useQueries({
    queries: tasks.map((task) => ({
      queryKey: ['writing', 'exam-draft', sessionId, task.id],
      queryFn: async ({ signal }) => {
        const list = await api.listWritingSubmissions({ taskId: task.id }, { signal });
        const draft = list.items.find((s) => s.examSessionId === sessionId && s.status === 'draft');
        return draft ? (await api.getWritingSubmission(draft.id, { signal })).submission : null;
      },
      staleTime: 0,
      gcTime: 0,
      refetchOnWindowFocus: false,
    })),
  });
  return { ready: results.every((r) => r.data !== undefined), error: results.find((r) => r.error)?.error ?? null, drafts: results.map((r) => r.data ?? null), refetch: () => results.forEach((r) => r.refetch()) };
}

function ExamEditor({ task, draft, sessionId, hidden, register }) {
  const range = task.wordRange ?? [140, 190];
  const { text, setText, status, flush } = useDraftEditor({ taskId: task.id, draft, scope: `exam${sessionId}`, examSessionId: sessionId });
  const wc = wordStatus(useMemo(() => countWords(text), [text]), range);
  useEffect(() => {
    register(task.id, flush);
    return () => register(task.id, null);
  }, [register, task.id, flush]);

  return (
    <div className={styles.editor} hidden={hidden}>
      <TaskPanel task={task} />
      <div className={styles.bar}>
        <WordCount status={wc} />
        <span className={styles.range}>
          Rango: {range[0]}–{range[1]} palabras
        </span>
        <SaveStatus status={status} />
      </div>
      <label htmlFor={`exam-text-${task.id}`} className="sr-only">
        Tu texto para {task.title}
      </label>
      <textarea
        id={`exam-text-${task.id}`}
        className={styles.text}
        lang="en"
        value={text}
        placeholder="Start writing here…"
        onChange={(event) => setText(event.target.value)}
        onBlur={() => flush()}
        {...EXAM_INPUT_PROPS}
      />
    </div>
  );
}

/**
 * Writing paper of the mock exam: Part 1 (essay) and the Part 2 task chosen at the start, each with its own
 * editor, word count and autosave. Handing in saves both drafts first; the server submits them and the
 * self-assessment comes afterwards.
 *
 * @param {{ session: any, paper: any, tasks: any[], examTitle: string, onSubmit: (paper: string) => Promise<void>, onAbandon: () => void }} props
 */
export function WritingPaperRun({ session, paper, tasks, examTitle, onSubmit, onAbandon }) {
  const { ready, error, drafts, refetch } = useExamDrafts(tasks, session.id);
  const [active, setActive] = useState(0);
  const flushers = useRef(new Map());
  const register = useMemo(
    () => (id, fn) => {
      if (fn) flushers.current.set(id, fn);
      else flushers.current.delete(id);
    },
    [],
  );

  return (
    <PaperFrame
      session={session}
      paper={paper}
      examTitle={examTitle}
      label="Writing"
      navigator={
        <SegmentedControl
          label="Tarea de Writing"
          value={String(active)}
          onChange={(value) => setActive(Number(value))}
          options={tasks.map((t, index) => ({ value: String(index), label: t.type === 'writing.p1' ? 'Part 1' : 'Part 2' }))}
        />
      }
      describe={(remainingMs) => `Se entregarán tus textos tal como están y te quedan ${secondsLeftText(remainingMs)}.`}
      onSubmit={async () => {
        await Promise.all([...flushers.current.values()].map((flush) => flush()));
        await onSubmit('writing');
      }}
      onAbandon={onAbandon}
    >
      {() =>
        error ? (
          <div className={styles.wrap}>
            <Banner kind="error" title="No he podido abrir tus borradores" action={<Button size="sm" onClick={refetch}>Reintentar</Button>}>
              {errorMessage(error)}
            </Banner>
          </div>
        ) : !ready ? (
          <div className={styles.wrap} aria-busy="true">
            <Skeleton height={320} />
          </div>
        ) : (
          <div className={styles.wrap}>
            {tasks.map((task, index) => (
              <ExamEditor key={task.id} task={task} draft={drafts[index]} sessionId={session.id} hidden={index !== active} register={register} />
            ))}
          </div>
        )
      }
    </PaperFrame>
  );
}
