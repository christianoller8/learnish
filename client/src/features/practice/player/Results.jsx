import { useEffect, useState } from 'react';
import { Banner, Icon, Slot, Sticker, XpTag } from '../../../design/index.js';
import { formatPercent } from '../../../lib/utils/format.js';
import { plural } from '../../../lib/utils/plural.js';
import { RichText } from '../RichText.jsx';
import { correctAnswerText } from './Feedback.jsx';
import styles from './Results.module.css';

/** How long the numbered slot waits for the sticker flight before the sticker takes its place. */
const SETTLE_MS = 3200;

/**
 * Album strip of the results stage. The slot of the sticker just won stays an empty numbered slot (the
 * celebration flies the sticker into `[data-sticker-slot]`) and then the sticker takes its place.
 * @param {{ page: any, wonNumber: number | null, component: string, won: { score: number, maxScore: number } | null, taskPart: string }} props
 */
function Stage({ page, wonNumber, component, won, taskPart }) {
  const [settled, setSettled] = useState(wonNumber == null);
  useEffect(() => {
    if (wonNumber == null) return undefined;
    const timer = setTimeout(() => setSettled(true), SETTLE_MS);
    return () => clearTimeout(timer);
  }, [wonNumber]);
  const stickers = page?.stickers ?? [];
  return (
    <div className={styles.stage} data-sticker-stage>
      <div className={styles.strip}>
        {stickers.slice(0, 8).map((s) => {
          const isWon = s.number === wonNumber;
          if (isWon && settled && won) {
            return <Sticker key={s.number} component={component} number={s.number} size="s" score={won.score} maxScore={won.maxScore} title={s.title} />;
          }
          if (s.obtainedAt != null && !isWon) {
            return <Sticker key={s.number} component={s.component ?? component} number={s.number} size="s" score={s.score} maxScore={s.maxScore} title={s.title} />;
          }
          return <Slot key={s.number} number={s.number} size="s" ariaLabel={`Cromo ${s.number}, ${isWon ? 'se pega ahora' : 'por conseguir'}`} />;
        })}
      </div>
      {wonNumber != null && <span className="sr-only">{taskPart}</span>}
    </div>
  );
}

/**
 * Results of a finished task (DESIGN.md §8.4g): score in display type, sticker stage, XP breakdown,
 * per-question list with explanations and actions.
 *
 * @param {{
 *   title: string, summary: { score: number, max: number, correct: number, total: number, ratio: number },
 *   rewards: any, albumPage: any, component: string, taskPart: string, stickerWon: boolean, generated?: boolean,
 *   mode: string, questions: { id: string, n: number, format: string }[], results: Record<string, any>,
 *   optionTextsOf: (questionId: string) => string[] | undefined,
 *   best: { score: number, max: number } | null,
 *   actions: import('react').ReactNode,
 * }} props
 */
export function Results({ summary, rewards, albumPage, component, taskPart, stickerWon, generated = false, mode, questions, results, optionTextsOf, best, actions }) {
  const percent = Math.round(summary.ratio * 100);
  const passed = mode === 'minitest' && summary.ratio >= 0.8;
  const sticker = rewards?.sticker ?? null;
  const wrong = questions.filter((q) => results[q.id] && !results[q.id].correct);
  return (
    <div className={styles.root}>
      <h1 className="t-h2">{mode === 'minitest' ? 'Mini-test terminado' : mode === 'review' ? 'Repaso terminado' : 'Set completado'}</h1>
      <p className={styles.score}>
        <b className="t-display">{summary.score}</b>
        <span className="t-lead">
          de {summary.max} puntos, {formatPercent(percent)} de acierto
        </span>
      </p>

      {mode === 'minitest' && (
        <Banner kind={passed ? 'success' : 'info'} title={passed ? 'Aprobado: has llegado al 80 %' : 'Te falta poco para aprobar'}>
          {passed ? 'Tu cromo de mini-test se pega en la página de Teoría.' : 'Necesitas un 80 % para aprobar. Repasa la ficha y vuelve a intentarlo.'}
        </Banner>
      )}

      {stickerWon && sticker ? (
        <Stage page={albumPage} wonNumber={sticker.number} component={component} won={{ score: sticker.score ?? summary.score, maxScore: sticker.maxScore ?? summary.max }} taskPart={taskPart} />
      ) : (
        <div className={styles.stage} data-sticker-stage>
          <p className={styles.noSticker}>
            <Icon name="album" size={20} />
            {generated
              ? 'Los ejercicios generados no dan cromo ni cuentan para tus estadísticas.'
              : best
                ? `Tu mejor nota sigue siendo ${best.score}/${best.max}.`
                : 'Sin cromo nuevo en este intento.'}
          </p>
        </div>
      )}
      {stickerWon && sticker && (
        <p className={styles.caption}>
          Cromo {String(sticker.number).padStart(3, '0')} pegado en la página de {taskPart}.
        </p>
      )}

      {rewards?.xpGained > 0 && (
        <section aria-labelledby="xp-breakdown" className={styles.xp}>
          <h2 id="xp-breakdown" className="t-h4">
            <XpTag amount={rewards.xpGained} /> en esta tarea
          </h2>
          <ul>
            {(rewards.items ?? []).map((item, index) => (
              <li key={index}>
                <span>{item.labelEs}</span>
                <b className="num">+{item.amount}</b>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section aria-labelledby="question-list" className={styles.list}>
        <h2 id="question-list" className="t-h3">
          {wrong.length === 0 ? 'Todas correctas' : plural(wrong.length, 'fallo', 'fallos')}
        </h2>
        <ul>
          {questions.map((q) => {
            const r = results[q.id];
            if (!r) return null;
            const state = r.correct ? 'correct' : r.partial ? 'partial' : 'incorrect';
            return (
              <li key={q.id} className={styles[state]}>
                <details>
                  <summary>
                    <span className={styles.qn}>{q.n}</span>
                    <Icon name={r.correct ? 'check-circle' : 'x-circle'} size={20} />
                    <span className={styles.qlabel}>
                      {r.correct ? 'Correcta' : r.partial ? `Parcial, ${r.score} de ${r.maxScore}` : 'Incorrecta'}
                    </span>
                    <span className={styles.qanswer} lang="en">
                      {correctAnswerText(r, optionTextsOf(q.id))}
                    </span>
                  </summary>
                  <p className={styles.explain}>
                    <RichText>{r.explanationEs}</RichText>
                  </p>
                </details>
              </li>
            );
          })}
        </ul>
      </section>

      <div className={styles.actions}>{actions}</div>
    </div>
  );
}
