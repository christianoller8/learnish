import { useEffect, useState } from 'react';
import { Button, Icon, XpTag } from '../../../design/index.js';
import { cx } from '../../../lib/utils/cx.js';
import { ExplainButton } from '../ExplainButton.jsx';
import { RichText } from '../RichText.jsx';
import { optionLetter } from '../answerState.js';
import styles from './Feedback.module.css';

const REASONS = {
  blank: 'Lo has dejado en blanco.',
  too_many_words: 'Sobran palabras: aquí va una sola, o las que pide el enunciado.',
  keyword_missing: 'Falta la palabra clave, y no se puede cambiar.',
  word_count: 'Usa entre 2 y 5 palabras, incluida la clave.',
};

/**
 * Text of the right answer for the feedback line.
 * @param {any} result  grade DTO
 * @param {string[]} [optionTexts]  option texts for choice answers (letter + text)
 */
export function correctAnswerText(result, optionTexts) {
  const answer = result?.correctAnswer;
  if (!answer) return '';
  if (typeof answer.choice === 'number') {
    const text = optionTexts?.[answer.choice];
    return text ? `${optionLetter(answer.choice)}. ${text}` : optionLetter(answer.choice);
  }
  return answer.text ?? '';
}

/**
 * Title of the feedback card.
 * @param {any} result
 */
export function feedbackTitle(result) {
  if (result.correct) return 'Correcto.';
  if (result.partial) return `Casi: ${result.score} de ${result.maxScore}.`;
  return 'No es esa.';
}

/**
 * Explanation panel after grading (DESIGN.md §7.4): opens with `grid-template-rows` 0fr → 1fr, announced
 * through `aria-live="polite"`. Offers "Marcar mi respuesta como válida" for written answers and "Reportar error".
 *
 * @param {{ result?: any, optionTexts?: string[], xp?: number, accepting?: boolean, onAccept?: (result: any) => void, onFlag?: (result: any) => void, hideAnswer?: boolean, explain?: boolean, className?: string }} props
 */
export function Feedback({ result, optionTexts, xp, accepting = false, onAccept, onFlag, hideAnswer = false, explain = false, className }) {
  // Opens one frame after the result mounts so the grid-rows transition 0fr -> 1fr actually runs.
  const [openedFor, setOpenedFor] = useState(null);
  useEffect(() => {
    if (!result) return undefined;
    const frame = requestAnimationFrame(() => setOpenedFor(result));
    return () => cancelAnimationFrame(frame);
  }, [result]);
  const open = Boolean(result) && openedFor === result;

  const state = result ? (result.correct ? 'correct' : result.partial ? 'partial' : 'incorrect') : 'none';
  const shown = correctAnswerText(result, optionTexts);
  const variants = (result?.acceptedAnswers ?? []).filter((a) => a !== shown);
  const first = result && !result.isFirstAttempt;

  return (
    <>
    <div className={cx(styles.feedback, open && styles.open, className)} data-state={state} aria-live="polite" aria-atomic="true">
      <div className={styles.inner}>
        {result && (
          <div className={styles.card}>
            <Icon name={result.correct ? 'check-circle' : 'x-circle'} size={22} className={styles.icon} />
            <div className={styles.body}>
              <p className={styles.title}>
                <span>{feedbackTitle(result)}</span>
                {xp > 0 && <XpTag amount={xp} />}
                {first && <span className={styles.repeat}>Repaso: no cuenta para la precisión</span>}
              </p>
              {!result.correct && result.reason && REASONS[result.reason] && <p className={styles.why}>{REASONS[result.reason]}</p>}
              {!hideAnswer && shown && !result.correct && (
                <p className={styles.answer}>
                  Respuesta: <b lang="en">{shown}</b>
                </p>
              )}
              {!hideAnswer && variants.length > 0 && (
                <p className={styles.variants}>
                  También vale:{' '}
                  <span lang="en">{variants.join(' · ')}</span>
                </p>
              )}
              {result.explanationEs && (
                <p className={styles.why}>
                  <RichText>{result.explanationEs}</RichText>
                </p>
              )}
              <div className={styles.actions}>
                {result.canAccept && onAccept && (
                  <Button size="sm" variant="secondary" icon="check" loading={accepting} onClick={() => onAccept(result)}>
                    Marcar mi respuesta como válida
                  </Button>
                )}
                {onFlag && (
                  <Button size="sm" variant="ghost" icon="flag" onClick={() => onFlag(result)}>
                    Reportar error
                  </Button>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
    {explain && open && result && !result.correct && result.attemptId != null && <ExplainButton attemptId={result.attemptId} />}
    </>
  );
}
