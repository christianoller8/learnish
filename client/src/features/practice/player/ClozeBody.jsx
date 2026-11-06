import { Fragment, useEffect, useRef, useState } from 'react';
import { ComponentChip } from '../../../design/index.js';
import { useMediaQuery } from '../../../lib/utils/useMediaQuery.js';
import { gapSentence, splitGaps } from '../answerState.js';
import { Feedback } from './Feedback.jsx';
import { ExampleGap, GapChoice, GapInput } from './Gap.jsx';
import { GapSheet, refocusGap } from './GapSheet.jsx';
import { OptionGroup } from './Option.jsx';
import styles from './Bodies.module.css';

/** Text of the example gap `{{0}}` for each cloze type. */
function exampleText(task) {
  const ex = task.example;
  if (!ex) return null;
  if (task.type === 'rue.p1') return ex.options?.[ex.answer] ?? null;
  return ex.answer ?? null;
}

/**
 * Continuous text with 8 gaps (Reading and Use of English Parts 1-3). Part 1 shows the chosen option inside
 * the gap and the four options in the side panel; Parts 2 and 3 are inline fields (the root word follows the
 * field in Part 3). The panel shows the current gap and its feedback. Under 768 px the panel becomes a bottom
 * sheet: tapping a Part 1 gap (or a graded gap of Parts 2 and 3) opens it.
 * @param {{ ctx: import('./bodyContext.js').BodyContext }} props
 */
export function ClozeBody({ ctx }) {
  const { task, questions, answers, results, current, setCurrent, component } = ctx;
  const isChoice = task.type === 'rue.p1';
  const byN = new Map(questions.map((q, index) => [q.n, { q, index }]));
  const publicByN = new Map(task.questions.map((q) => [q.n, q]));
  const refs = useRef(new Map());
  const example = exampleText(task);
  const currentQ = questions[current];
  const currentPublic = publicByN.get(currentQ?.n);
  const phone = useMediaQuery('(max-width: 767px)');
  const [sheetOpen, setSheetOpen] = useState(false);

  // Typing flows gap to gap: moving to a gap focuses its field.
  useEffect(() => {
    if (isChoice || !currentQ || ctx.readOnly) return;
    const input = refs.current.get(currentQ.n);
    if (input && document.activeElement !== input && !results[currentQ.id]) input.focus({ preventScroll: false });
  }, [current, isChoice, currentQ, results, ctx.readOnly]);

  const next = (index) => {
    // Next ungraded gap after this one; at the end, ask for the check.
    for (let i = index + 1; i < questions.length; i += 1) {
      if (!results[questions[i].id]) {
        setCurrent(i);
        return;
      }
    }
    ctx.requestCheck?.();
  };

  const openSheet = (index) => {
    setCurrent(index);
    setSheetOpen(true);
  };
  const closeSheet = () => {
    setSheetOpen(false);
    if (currentQ) refocusGap(currentQ.n);
  };
  // Next gap that still needs an answer; with none left the sheet just closes.
  const nextIndex = questions.findIndex((q, i) => i > current && !results[q.id]);
  const nextGap = () => {
    if (nextIndex >= 0) setCurrent(nextIndex);
    else closeSheet();
  };

  const renderGap = (n) => {
    const entry = byN.get(n);
    if (!entry) return null;
    const { q, index } = entry;
    const result = results[q.id];
    if (isChoice) {
      const choice = answers[q.id]?.choice;
      const optionsOfGap = publicByN.get(n)?.options ?? [];
      return <GapChoice n={n} text={choice != null ? optionsOfGap[choice] : undefined} result={result} current={index === current} onClick={() => (phone ? openSheet(index) : setCurrent(index))} />;
    }
    return (
      <GapInput
        ref={(node) => {
          if (node) refs.current.set(n, node);
          else refs.current.delete(n);
        }}
        n={n}
        value={answers[q.id]?.text ?? ''}
        result={result}
        current={index === current}
        stem={task.type === 'rue.p3' ? publicByN.get(n)?.stem : undefined}
        disabled={ctx.readOnly}
        onChange={(value) => ctx.setAnswer(q.id, { text: value })}
        onFocus={() => setCurrent(index)}
        onEnter={() => next(index)}
        onOpen={phone ? () => openSheet(index) : undefined}
      />
    );
  };

  // Sentence, answer area and feedback of the current gap: the side panel on wide screens, the sheet on phones.
  const panelBody = currentQ && (
    <>
      <div className={styles.context} lang="en">
        {(() => {
          const sentence = gapSentence(task.text, currentQ.n);
          return (
            <>
              {sentence.before}
              <mark>{isChoice && answers[currentQ.id]?.choice != null ? currentPublic?.options?.[answers[currentQ.id].choice] : '____'}</mark>
              {sentence.after}
            </>
          );
        })()}
      </div>
      {isChoice ? (
        <OptionGroup
          label={`Opciones del hueco ${currentQ.n}`}
          options={currentPublic?.options ?? []}
          value={answers[currentQ.id]?.choice}
          correct={results[currentQ.id]?.correctAnswer?.choice}
          graded={Boolean(results[currentQ.id])}
          disabled={ctx.readOnly}
          onSelect={(index) => ctx.setAnswer(currentQ.id, { choice: index })}
        />
      ) : (
        <div className={styles.hint}>
          <span>{task.type === 'rue.p3' ? 'Forma la palabra que encaja' : 'Una palabra'}</span>
          {task.type === 'rue.p3' && currentPublic?.stem && (
            <b className={styles.stemBig} lang="en">
              {currentPublic.stem}
            </b>
          )}
        </div>
      )}
      {ctx.showFeedback && (
        <Feedback
          result={results[currentQ.id]}
          optionTexts={currentPublic?.options}
          xp={ctx.xp[currentQ.id]}
          accepting={ctx.acceptingId === results[currentQ.id]?.attemptId}
          onAccept={ctx.onAccept}
          onFlag={ctx.onFlag}
          explain={ctx.canExplain}
        />
      )}
    </>
  );

  return (
    <div className={styles.split}>
      <div className={styles.reading}>
        <p className={styles.rubric} lang="en">
          {task.instructions}
        </p>
        <h2 className={styles.title} lang="en">
          {task.title}
        </h2>
        <div className={styles.cloze} lang="en">
          {task.text.map((paragraph, pIndex) => (
            <p key={pIndex}>
              {splitGaps(paragraph).map((part, index) => {
                if ('text' in part) return <Fragment key={index}>{part.text}</Fragment>;
                if (part.gap === 0) return example ? <ExampleGap key={index} text={example} /> : null;
                return <Fragment key={index}>{renderGap(part.gap)}</Fragment>;
              })}
            </p>
          ))}
        </div>
      </div>

      {phone ? (
        <>
          {ctx.footer && <div className={styles.phoneFooter}>{ctx.footer}</div>}
          <GapSheet
            open={sheetOpen && Boolean(currentQ)}
            onClose={closeSheet}
            title={currentQ ? `Hueco ${currentQ.n} de ${questions.length}` : 'Hueco'}
            showNext={!ctx.showFeedback || Boolean(currentQ && results[currentQ.id])}
            hasNext={nextIndex >= 0}
            onNext={nextGap}
          >
            {panelBody}
          </GapSheet>
        </>
      ) : (
        <aside className={styles.panel} aria-label="Hueco actual">
          {currentQ && (
            <div className={styles.panelTop}>
              <span className={styles.panelCount}>
                Hueco {currentQ.n} de {questions.length}
              </span>
              {component && <ComponentChip component={component} />}
            </div>
          )}
          {panelBody}
          {ctx.footer}
        </aside>
      )}
    </div>
  );
}
