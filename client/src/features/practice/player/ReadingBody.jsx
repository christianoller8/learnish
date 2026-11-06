import { useState } from 'react';
import { SegmentedControl } from '../../../design/index.js';
import { cx } from '../../../lib/utils/cx.js';
import { useMediaQuery } from '../../../lib/utils/useMediaQuery.js';
import { optionLetter } from '../answerState.js';
import { ItemCard } from './ItemsBody.jsx';
import { MatchSelect } from './MatchSelect.jsx';
import { OptionGroup } from './Option.jsx';
import styles from './ReadingBody.module.css';

/** Text pane: Part 5 paragraphs or Part 7 lettered sections. */
function TextPane({ task, highlight }) {
  return (
    <div className={styles.text} lang="en">
      <p className={styles.rubric}>{task.instructions}</p>
      <h2 className={styles.title}>{task.title}</h2>
      {task.type === 'rue.p5' ? (
        task.text.map((paragraph, index) => <p key={index}>{paragraph}</p>)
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
                <p key={pIndex}>{paragraph}</p>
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
  const isMatching = task.type === 'rue.p7';
  const answered = questions.filter((q) => answers[q.id] || results[q.id]).length;

  // The section of the letter being considered (hover/focus) or of the current answer.
  const currentChoice = answers[questions[ctx.current]?.id]?.choice;
  const highlight = preview ?? (isMatching ? currentChoice : null);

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
          <TextPane task={task} highlight={highlight} />
        </div>
        <div hidden={tab !== 'questions'}>{questionsPane}</div>
      </div>
    );
  }

  return (
    <div className={styles.wide}>
      <div className={styles.textCol}>
        <TextPane task={task} highlight={highlight} />
      </div>
      <div className={styles.questionCol}>{questionsPane}</div>
    </div>
  );
}
