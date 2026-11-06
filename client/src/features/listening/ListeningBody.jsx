import { Fragment, useState } from 'react';
import { GapInput } from '../practice/player/Gap.jsx';
import { ItemCard } from '../practice/player/ItemsBody.jsx';
import { MatchSelect } from '../practice/player/MatchSelect.jsx';
import { OptionGroup } from '../practice/player/Option.jsx';
import { optionLetter } from '../practice/answerState.js';
import styles from '../practice/player/Bodies.module.css';
import local from './ListeningBody.module.css';
import { AudioPlayer } from './AudioPlayer.jsx';
import { Transcript } from './Transcript.jsx';
import { useVoices } from '../../lib/speech/useVoices.js';

/**
 * Listening Parts 1-4 as stacked cards. In practice every audio has its own controls and the transcript opens
 * once the question is graded; in a mock exam (`ctx.mode === 'exam'`) the runner plays the audio itself, so
 * neither controls nor transcripts are drawn here.
 * @param {{ ctx: import('../practice/player/bodyContext.js').BodyContext }} props
 */
export function ListeningBody({ ctx }) {
  const { task, questions, results } = ctx;
  const exam = ctx.mode === 'exam';
  const voices = useVoices();
  // Fragment that sounds, by player (a shared one for Parts 2 and 4, one per question for Parts 1 and 3).
  const [active, setActive] = useState({});
  const watch = (key) => (position) => setActive((prev) => ({ ...prev, [key]: position }));
  const allGraded = questions.every((q) => results[q.id]);
  const used = new Set(questions.map((q) => ctx.answers[q.id]?.choice).filter((c) => typeof c === 'number'));

  const sharedAudio = (task.type === 'listening.p2' || task.type === 'listening.p4') && !exam;

  return (
    <div className={styles.items}>
      <div className={styles.intro}>
        <p className={local.rubric} lang="en">
          {task.instructions}
        </p>
        {task.instructionsEs && <p className="t-small">{task.instructionsEs}</p>}
        {!exam && task.intro && task.type !== 'listening.p1' && (
          <p className={local.intro} lang="en">
            {task.intro}
          </p>
        )}
      </div>

      {sharedAudio && (
        <div className={local.sticky}>
          <AudioPlayer turns={task.script} label="Audio de la parte" voices={voices} onActive={watch('part')} />
        </div>
      )}

      {task.type === 'listening.p3' && (
        <section className={local.options} aria-label="Lista de opciones">
          <h2 className="t-h4" lang="en">
            {task.theme}
          </h2>
          <ol>
            {task.options.map((option, index) => (
              <li key={index} className={used.has(index) ? local.used : undefined}>
                <b>{optionLetter(index)}</b>
                <span lang="en">{option}</span>
              </li>
            ))}
          </ol>
        </section>
      )}

      {task.questions.map((q, index) => {
        const question = questions[index];
        const result = results[question.id];
        const choice = ctx.answers[question.id]?.choice;
        const pick = (value) => {
          ctx.setCurrent(index);
          ctx.setAnswer(question.id, { choice: value });
        };
        return (
          <ItemCard key={q.id} ctx={ctx} index={index} optionTexts={task.type === 'listening.p3' ? task.options : q.options}>
            {task.type === 'listening.p1' && (
              <>
                <p className={local.situation} lang="en">
                  {q.context}
                </p>
                {!exam && <AudioPlayer turns={q.script} label={`Extracto ${q.n}`} compact voices={voices} onActive={watch(q.id)} />}
                <p className={styles.prompt} lang="en">
                  {q.stem}
                </p>
                <OptionGroup label={`Opciones de la pregunta ${q.n}`} options={q.options} value={choice} correct={result?.correctAnswer?.choice} graded={Boolean(result)} disabled={ctx.readOnly} onSelect={pick} />
                {result && !exam && <Transcript script={q.script} active={active[q.id]} />}
              </>
            )}
            {task.type === 'listening.p2' && (
              <p className={styles.prompt} lang="en">
                <Fragment>{q.before} </Fragment>
                <GapInput
                  n={q.n}
                  value={ctx.answers[question.id]?.text ?? ''}
                  result={result}
                  current={false}
                  disabled={ctx.readOnly}
                  onChange={(text) => ctx.setAnswer(question.id, { text })}
                  onFocus={() => ctx.setCurrent(index)}
                  onEnter={() => (index < questions.length - 1 ? ctx.setCurrent(index + 1) : ctx.requestCheck?.())}
                />
                <Fragment> {q.after}</Fragment>
              </p>
            )}
            {task.type === 'listening.p3' && (
              <>
                <p className={local.speaker} lang="en">
                  {q.speakerLabel}
                </p>
                {!exam && <AudioPlayer turns={q.script} label={q.speakerLabel} compact voices={voices} onActive={watch(q.id)} />}
                <MatchSelect
                  label={`Opción de ${q.speakerLabel}`}
                  count={task.options.length}
                  value={choice}
                  correct={result?.correctAnswer?.choice}
                  graded={Boolean(result)}
                  disabled={ctx.readOnly}
                  used={used}
                  onSelect={pick}
                />
                {result && !exam && <Transcript script={q.script} active={active[q.id]} />}
              </>
            )}
            {task.type === 'listening.p4' && (
              <>
                <p className={styles.prompt} lang="en">
                  {q.stem}
                </p>
                <OptionGroup label={`Opciones de la pregunta ${q.n}`} options={q.options} value={choice} correct={result?.correctAnswer?.choice} graded={Boolean(result)} disabled={ctx.readOnly} onSelect={pick} />
              </>
            )}
          </ItemCard>
        );
      })}

      {!exam && allGraded && (task.type === 'listening.p2' || task.type === 'listening.p4') && <Transcript script={task.script} title="Ver la transcripción completa" defaultOpen active={active.part} />}
    </div>
  );
}
