import { Fragment, useEffect, useRef } from 'react';
import { ComponentChip } from '../../../design/index.js';
import { Feedback } from './Feedback.jsx';
import { GapInput } from './Gap.jsx';
import { KwtField } from './KwtField.jsx';
import { OptionGroup } from './Option.jsx';
import styles from './Bodies.module.css';

/**
 * One question as a card (number, content, feedback). Shared by Part 4, mini-tests and Listening.
 * @param {{ ctx: import('./bodyContext.js').BodyContext, index: number, optionTexts?: string[], children: import('react').ReactNode }} props
 */
export function ItemCard({ ctx, index, optionTexts, children }) {
  const q = ctx.questions[index];
  const result = ctx.results[q.id];
  return (
    <article className={styles.item} data-current={index === ctx.current} data-question={q.id} aria-label={`Pregunta ${q.n}`}>
      <div className={styles.itemHead}>
        <span className={styles.itemN}>{q.n}</span>
        {ctx.component && <ComponentChip component={ctx.component} />}
      </div>
      {children}
      {ctx.showFeedback && (
        <Feedback
          result={result}
          optionTexts={optionTexts}
          xp={ctx.xp[q.id]}
          accepting={ctx.acceptingId === result?.attemptId}
          onAccept={ctx.onAccept}
          onFlag={ctx.onFlag}
          explain={ctx.canExplain}
        />
      )}
    </article>
  );
}

/** Splits a mini-test prompt around its single `___`. */
function promptParts(prompt) {
  const [before, ...rest] = (prompt ?? '').split('___');
  return { before, after: rest.join('___') };
}

/** One mini-test question by its own format: mcq, gap, wordform or kwt. */
function DrillItem({ ctx, index, q, register }) {
  const question = ctx.questions[index];
  const result = ctx.results[question.id];
  const value = ctx.answers[question.id];
  if (q.format === 'kwt') {
    return (
      <KwtField
        ref={register}
        question={q}
        value={value?.text ?? ''}
        result={result}
        disabled={ctx.readOnly}
        onChange={(text) => ctx.setAnswer(question.id, { text })}
        onFocus={() => ctx.setCurrent(index)}
        onEnter={ctx.requestCheck}
      />
    );
  }
  const { before, after } = promptParts(q.prompt);
  if (q.format === 'mcq') {
    return (
      <>
        <p className={styles.prompt} lang="en">
          {before}
          <b>____</b>
          {after}
        </p>
        <OptionGroup
          label={`Opciones de la pregunta ${q.n}`}
          options={q.options}
          value={value?.choice}
          correct={result?.correctAnswer?.choice}
          graded={Boolean(result)}
          disabled={ctx.readOnly}
          onSelect={(choice) => {
            ctx.setCurrent(index);
            ctx.setAnswer(question.id, { choice });
          }}
        />
      </>
    );
  }
  return (
    <p className={styles.prompt} lang="en">
      {before}
      <GapInput
        ref={register}
        n={q.n}
        value={value?.text ?? ''}
        result={result}
        current={false}
        stem={q.format === 'wordform' ? q.stem : undefined}
        disabled={ctx.readOnly}
        onChange={(text) => ctx.setAnswer(question.id, { text })}
        onFocus={() => ctx.setCurrent(index)}
        onEnter={ctx.requestCheck}
      />
      {after}
    </p>
  );
}

/**
 * Stacked question cards for Part 4 (key word transformation) and mini-tests (mixed formats).
 * @param {{ ctx: import('./bodyContext.js').BodyContext }} props
 */
export function ItemsBody({ ctx }) {
  const { task, questions } = ctx;
  const inputs = useRef(new Map());

  // Scroll the current card into view when the navigator moves (instant: keyboard-driven).
  useEffect(() => {
    const q = questions[ctx.current];
    if (!q) return;
    const card = document.querySelector(`[data-question="${CSS.escape(q.id)}"]`);
    card?.scrollIntoView({ block: 'nearest' });
    const input = inputs.current.get(q.id);
    if (input && !ctx.results[q.id] && document.activeElement?.tagName !== 'INPUT') input.focus({ preventScroll: true });
  }, [ctx.current]); // eslint-disable-line react-hooks/exhaustive-deps -- only when the user moves

  return (
    <div className={styles.items}>
      <div className={styles.intro}>
        <p className={styles.rubric} lang="en">
          {task.instructions}
        </p>
        {task.instructionsEs && <p className="t-small">{task.instructionsEs}</p>}
      </div>
      {task.questions.map((q, index) => {
        const question = questions[index];
        return (
          <Fragment key={q.id}>
            <ItemCard ctx={ctx} index={index} optionTexts={q.options}>
              {task.type === 'rue.p4' || task.type === 'drill' ? (
                task.type === 'rue.p4' ? (
                  <KwtField
                    ref={(node) => node && inputs.current.set(question.id, node)}
                    question={q}
                    value={ctx.answers[question.id]?.text ?? ''}
                    result={ctx.results[question.id]}
                    disabled={ctx.readOnly}
                    onChange={(text) => ctx.setAnswer(question.id, { text })}
                    onFocus={() => ctx.setCurrent(index)}
                    onEnter={() => (index < questions.length - 1 ? ctx.setCurrent(index + 1) : ctx.requestCheck?.())}
                  />
                ) : (
                  <DrillItem ctx={ctx} index={index} q={q} register={(node) => node && inputs.current.set(question.id, node)} />
                )
              ) : null}
            </ItemCard>
          </Fragment>
        );
      })}
    </div>
  );
}
