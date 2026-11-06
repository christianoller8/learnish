import { Fragment, useState } from 'react';
import { ComponentChip, SegmentedControl } from '../../../design/index.js';
import { cx } from '../../../lib/utils/cx.js';
import { useMediaQuery } from '../../../lib/utils/useMediaQuery.js';
import { optionLetter, splitGaps } from '../answerState.js';
import { Feedback } from './Feedback.jsx';
import { GapSheet, refocusGap } from './GapSheet.jsx';
import styles from './GappedBody.module.css';

/**
 * Gapped text (Reading Part 6): six sentences have been removed from the text and seven are offered (A-G),
 * one extra. Pick a gap (click or ←/→) and then a sentence (click or A-G). The placed sentence appears in
 * the text on a grey ground; a sentence already used elsewhere is dimmed with its gap number. Under 768 px the
 * bank of sentences is a bottom sheet that opens when a gap is tapped; from 768 to 1023 px the tabs stay.
 * @param {{ ctx: import('./bodyContext.js').BodyContext }} props
 */
export function GappedBody({ ctx }) {
  const { task, questions, answers, results, current } = ctx;
  const narrow = useMediaQuery('(max-width: 1023px)');
  const phone = useMediaQuery('(max-width: 767px)');
  const [tab, setTab] = useState('text');
  const [sheetOpen, setSheetOpen] = useState(false);
  const byN = new Map(questions.map((q, index) => [q.n, { q, index }]));

  // Which sentence sits in which gap (draft or graded).
  const placed = new Map();
  for (const q of questions) {
    const choice = answers[q.id]?.choice;
    if (typeof choice === 'number') placed.set(choice, q.n);
  }
  const currentQ = questions[current];
  const currentResult = currentQ ? results[currentQ.id] : null;

  const text = (
    <div className={styles.text} lang="en">
      <p className={styles.rubric}>{task.instructions}</p>
      <h2 className={styles.title}>{task.title}</h2>
      {task.text.map((paragraph, pIndex) => (
        <p key={pIndex}>
          {splitGaps(paragraph).map((part, index) => {
            if ('text' in part) return <Fragment key={index}>{part.text}</Fragment>;
            const entry = byN.get(part.gap);
            if (!entry) return null;
            const { q, index: qIndex } = entry;
            const choice = answers[q.id]?.choice;
            const result = results[q.id];
            const state = result ? (result.correct ? 'correct' : 'incorrect') : qIndex === current ? 'current' : 'idle';
            return (
              <button
                key={index}
                type="button"
                className={cx(styles.slot, styles[state], typeof choice === 'number' && styles.filled)}
                aria-label={`Hueco ${q.n}${typeof choice === 'number' ? `: frase ${optionLetter(choice)}` : ', vacío'}`}
                data-gap={q.n}
                onClick={() => {
                  ctx.setCurrent(qIndex);
                  if (phone) setSheetOpen(true);
                  else if (narrow) setTab('sentences');
                }}
              >
                <span className={styles.n} aria-hidden="true">
                  {q.n}
                </span>
                <span className={styles.slotText}>{typeof choice === 'number' ? task.sentences[choice] : <i>Elige una frase</i>}</span>
              </button>
            );
          })}
        </p>
      ))}
    </div>
  );

  // Gap that still needs a sentence after the current one; with none left the sheet closes.
  const nextIndex = questions.findIndex((q, i) => i > ctx.current && !results[q.id]);
  const closeSheet = () => {
    setSheetOpen(false);
    if (currentQ) refocusGap(currentQ.n);
  };

  const bank = (
    <aside className={styles.bank} aria-label="Frases">
      {!phone && (
        <div className={styles.bankTop}>
          <span className={styles.count}>
            Hueco {currentQ?.n} de {questions.length}
          </span>
          {ctx.component && <ComponentChip component={ctx.component} />}
        </div>
      )}
      <div role="radiogroup" aria-label={`Frase para el hueco ${currentQ?.n}`} className={styles.sentences}>
        {task.sentences.map((sentence, index) => {
          const usedBy = placed.get(index);
          const isMine = usedBy === currentQ?.n;
          const locked = Boolean(currentResult) || ctx.readOnly;
          const disabled = locked || (usedBy != null && !isMine);
          const right = currentResult?.correctAnswer?.choice === index;
          return (
            <button
              key={index}
              type="button"
              role="radio"
              aria-checked={isMine}
              aria-disabled={disabled || undefined}
              className={cx(styles.sentence, isMine && styles.mine, usedBy != null && !isMine && styles.used, right && styles.right, currentResult && isMine && !currentResult.correct && styles.wrong)}
              onClick={() => {
                if (!disabled && currentQ) ctx.setAnswer(currentQ.id, { choice: index });
              }}
            >
              <span className={styles.key} aria-hidden="true">
                {optionLetter(index)}
              </span>
              <span className={styles.sentenceText} lang="en">
                <span className="sr-only">{optionLetter(index)}. </span>
                {sentence}
              </span>
              {usedBy != null && !isMine && <span className={styles.tag}>Hueco {usedBy}</span>}
            </button>
          );
        })}
      </div>
      {ctx.showFeedback && (
        <Feedback
          result={currentResult}
          optionTexts={task.sentences}
          xp={currentQ ? ctx.xp[currentQ.id] : undefined}
          accepting={ctx.acceptingId === currentResult?.attemptId}
          onAccept={ctx.onAccept}
          onFlag={ctx.onFlag}
          explain={ctx.canExplain}
        />
      )}
      {!phone && ctx.footer}
    </aside>
  );

  if (phone) {
    return (
      <div className={styles.narrow}>
        {text}
        {ctx.footer}
        <GapSheet
          open={sheetOpen && Boolean(currentQ)}
          onClose={closeSheet}
          title={currentQ ? `Hueco ${currentQ.n} de ${questions.length}` : 'Hueco'}
          showNext={!ctx.showFeedback || Boolean(currentResult)}
          hasNext={nextIndex >= 0}
          onNext={() => (nextIndex >= 0 ? ctx.setCurrent(nextIndex) : closeSheet())}
        >
          {bank}
        </GapSheet>
      </div>
    );
  }

  if (narrow) {
    return (
      <div className={styles.narrow}>
        <SegmentedControl
          label="Vista"
          value={tab}
          onChange={setTab}
          options={[
            { value: 'text', label: 'Texto' },
            { value: 'sentences', label: 'Frases' },
          ]}
        />
        <div hidden={tab !== 'text'}>{text}</div>
        <div hidden={tab !== 'sentences'}>{bank}</div>
      </div>
    );
  }
  return (
    <div className={styles.wide}>
      <div className={styles.textCol}>{text}</div>
      <div className={styles.bankCol}>{bank}</div>
    </div>
  );
}
