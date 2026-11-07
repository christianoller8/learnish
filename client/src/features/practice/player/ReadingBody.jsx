import { Fragment, useEffect, useMemo, useRef, useState } from 'react';
import { Button, SegmentedControl } from '../../../design/index.js';
import { cx } from '../../../lib/utils/cx.js';
import { useMediaQuery } from '../../../lib/utils/useMediaQuery.js';
import { optionLetter } from '../answerState.js';
import { findEvidenceRanges, segmentParagraph } from '../evidence.js';
import { useReduced } from '../useReduced.js';
import { ItemCard } from './ItemsBody.jsx';
import { MatchSelect } from './MatchSelect.jsx';
import { OptionGroup } from './Option.jsx';
import styles from './ReadingBody.module.css';

/** Paragraph with the evidence of graded questions underlined; the current question's quote is also highlighted. */
function MarkedParagraph({ text, marks, currentId }) {
  if (marks.length === 0) return <p>{text}</p>;
  return (
    <p>
      {segmentParagraph(text, marks).map((piece, index) => {
        if (piece.ids.length === 0) return <Fragment key={index}>{piece.text}</Fragment>;
        const now = currentId != null && piece.ids.includes(currentId);
        return (
          <mark key={index} className={cx(styles.evidence, now && styles.evidenceNow)} data-evidence-current={now || undefined}>
            {piece.text}
          </mark>
        );
      })}
    </p>
  );
}

/** The closest ancestor that scrolls vertically (the wide layout's text column), or null when the page itself scrolls. */
function scrollParent(element) {
  for (let node = element?.parentElement; node && node !== document.body; node = node.parentElement) {
    if (/(auto|scroll)/.test(getComputedStyle(node).overflowY)) return node;
  }
  return null;
}

/**
 * Brings the evidence into view by scrolling only the text column, centred, so the feedback and "Siguiente" never jump off
 * screen. With no scrolling column (narrow layout) it moves the page the minimum needed.
 */
function revealInPane(mark, behavior) {
  if (!mark) return;
  const pane = scrollParent(mark);
  if (!pane) {
    mark.scrollIntoView?.({ block: 'nearest', behavior });
    return;
  }
  const paneBox = pane.getBoundingClientRect();
  const markBox = mark.getBoundingClientRect();
  const top = pane.scrollTop + (markBox.top - paneBox.top) - (pane.clientHeight - markBox.height) / 2;
  pane.scrollTo?.({ top: Math.max(0, top), behavior });
}

/** Text pane: Part 5 paragraphs or Part 7 lettered sections. `marks` are the evidence ranges by flat paragraph index. */
function TextPane({ task, highlight, marks, currentId, paneRef }) {
  const markFor = (flat) => marks.filter((m) => m.paragraph === flat);
  // Flat paragraph index of the first paragraph of each section (Part 7).
  const sectionStart = (task.sections ?? []).reduce((acc, section) => [...acc, acc[acc.length - 1] + section.text.length], [0]);
  return (
    <div className={styles.text} lang="en" ref={paneRef}>
      <p className={styles.rubric}>{task.instructions}</p>
      <h2 className={styles.title}>{task.title}</h2>
      {task.type === 'rue.p5' ? (
        task.text.map((paragraph, index) => <MarkedParagraph key={index} text={paragraph} marks={markFor(index)} currentId={currentId} />)
      ) : (
        <>
          {task.intro && <p className={styles.standfirst}>{task.intro}</p>}
          {task.sections.map((section, index) => (
            <section key={section.label} className={cx(styles.section, highlight === index && styles.highlight)} aria-label={`Sección ${section.label}`}>
              <h3>
                <span className={styles.label} aria-hidden="true">
                  {section.label}
                </span>
                {section.title}
              </h3>
              {section.text.map((paragraph, pIndex) => (
                <MarkedParagraph key={pIndex} text={paragraph} marks={markFor(sectionStart[index] + pIndex)} currentId={currentId} />
              ))}
            </section>
          ))}
        </>
      )}
    </div>
  );
}

/**
 * Long text with questions side by side (Reading Parts 5 and 7). Wide screens: text 7/12 and questions
 * 5/12 with their own scroll; narrow ones: "Texto" and "Preguntas" tabs that keep each scroll position.
 * @param {{ ctx: import('./bodyContext.js').BodyContext }} props
 */
export function ReadingBody({ ctx }) {
  const { task, questions, answers, results } = ctx;
  const narrow = useMediaQuery('(max-width: 1023px)');
  const [tab, setTab] = useState('text');
  const [preview, setPreview] = useState(null);
  const [showTick, setShowTick] = useState(0);
  const paneRef = useRef(null);
  const reduced = useReduced();
  const isMatching = task.type === 'rue.p7';
  const answered = questions.filter((q) => answers[q.id] || results[q.id]).length;

  // The section of the letter being considered (hover/focus) or of the current answer.
  const currentChoice = answers[questions[ctx.current]?.id]?.choice;
  const highlight = preview ?? (isMatching ? currentChoice : null);

  // Evidence of the questions graded so far (never present before grading: the server only sends it then).
  const paragraphs = useMemo(() => (task.type === 'rue.p5' ? task.text : task.sections.flatMap((section) => section.text)), [task]);
  const evidence = useMemo(() => {
    const byQuestion = new Map();
    questions.forEach((question) => {
      const quote = results[question.id]?.evidence;
      if (quote) byQuestion.set(question.id, findEvidenceRanges(paragraphs, quote));
    });
    return byQuestion;
  }, [paragraphs, questions, results]);
  const marks = useMemo(() => [...evidence].flatMap(([id, ranges]) => ranges.map((range) => ({ ...range, id }))), [evidence]);
  const currentId = questions[ctx.current]?.id;
  const currentHasEvidence = (evidence.get(currentId)?.length ?? 0) > 0;

  // The quote of the current question comes into view (instantly with reduced motion).
  useEffect(() => {
    if (!currentHasEvidence) return;
    revealInPane(paneRef.current?.querySelector('[data-evidence-current]'), reduced ? 'auto' : 'smooth');
  }, [currentId, currentHasEvidence, showTick, narrow, tab, reduced]);

  const questionsPane = (
    <div className={styles.questions}>
      {task.questions.map((q, index) => {
        const question = questions[index];
        const result = results[question.id];
        const value = answers[question.id]?.choice;
        return (
          <ItemCard key={q.id} ctx={ctx} index={index} optionTexts={isMatching ? undefined : q.options}>
            <p className={styles.stem} lang="en">
              {isMatching ? q.prompt : q.stem}
            </p>
            {isMatching ? (
              <MatchSelect
                label={`Sección de la pregunta ${q.n}`}
                count={task.sections.length}
                value={value}
                correct={result?.correctAnswer?.choice}
                graded={Boolean(result)}
                disabled={ctx.readOnly}
                onSelect={(choice) => {
                  ctx.setCurrent(index);
                  ctx.setAnswer(question.id, { choice });
                }}
                onPreview={setPreview}
              />
            ) : (
              <OptionGroup
                label={`Opciones de la pregunta ${q.n}`}
                options={q.options}
                value={value}
                correct={result?.correctAnswer?.choice}
                graded={Boolean(result)}
                disabled={ctx.readOnly}
                onSelect={(choice) => {
                  ctx.setCurrent(index);
                  ctx.setAnswer(question.id, { choice });
                }}
              />
            )}
            {(evidence.get(question.id)?.length ?? 0) > 0 && (
              <Button
                size="sm"
                variant="ghost"
                icon="search"
                className={styles.seeEvidence}
                onClick={() => {
                  ctx.setCurrent(index);
                  setTab('text');
                  setShowTick((n) => n + 1);
                }}
              >
                Ver en el texto
              </Button>
            )}
            {isMatching && result && !result.correct && (
              <p className={styles.where}>
                Está en la sección {optionLetter(result.correctAnswer.choice)}: <span lang="en">{task.sections[result.correctAnswer.choice]?.title}</span>.
              </p>
            )}
          </ItemCard>
        );
      })}
      {ctx.footer}
    </div>
  );

  if (narrow) {
    return (
      <div className={styles.narrow}>
        <SegmentedControl
          label="Vista"
          value={tab}
          onChange={setTab}
          className={styles.tabs}
          options={[
            { value: 'text', label: 'Texto' },
            { value: 'questions', label: `Preguntas ${questions[0]?.n}–${questions.at(-1)?.n} (${answered})` },
          ]}
        />
        <div hidden={tab !== 'text'}>
          <TextPane task={task} highlight={highlight} marks={marks} currentId={currentId} paneRef={paneRef} />
        </div>
        <div hidden={tab !== 'questions'}>{questionsPane}</div>
      </div>
    );
  }

  return (
    <div className={styles.wide}>
      <div className={styles.textCol}>
        <TextPane task={task} highlight={highlight} marks={marks} currentId={currentId} paneRef={paneRef} />
      </div>
      <div className={styles.questionCol}>{questionsPane}</div>
    </div>
  );
}
