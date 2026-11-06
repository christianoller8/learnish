import { Fragment } from 'react';
import { splitGaps } from '../answerState.js';
import { GapInput } from '../player/Gap.jsx';
import { KwtField } from '../player/KwtField.jsx';
import { OptionGroup } from '../player/Option.jsx';
import styles from './review.module.css';

/** Question number from its id (`rue-p2-001.5` → 5). */
export function questionNumber(questionId) {
  return Number(String(questionId).split('.').pop()) || 0;
}

/** Answer format of a review item from its context. */
export function formatOfContext(context) {
  if (!context) return null;
  if (context.kind === 'gap-choice' || context.kind === 'listening-extract') return 'choice';
  if (context.kind === 'kwt') return 'kwt';
  return 'text';
}

/**
 * One question out of its task (error review of `reviewMode: 'item'`), drawn from its `context`:
 * a sentence with its gap (`gap-choice`, `gap-text`, `gap-stem`), a key word transformation (`kwt`) or a
 * listening extract (`listening-extract`, with `audio` rendered by the caller).
 * @param {{ item: { questionId: string }, context: any, value: any, result?: any, disabled?: boolean, onChange: (response: any) => void, onEnter?: () => void, audio?: import('react').ReactNode }} props
 */
export function SingleQuestion({ item, context, value, result, disabled, onChange, onEnter, audio }) {
  const n = questionNumber(item.questionId);
  if (context.kind === 'kwt') {
    return (
      <KwtField
        question={{ n, sentence: context.sentence, keyword: context.keyword, before: context.before, after: context.after }}
        value={value?.text ?? ''}
        result={result}
        disabled={disabled}
        onChange={(text) => onChange({ text })}
        onEnter={onEnter}
      />
    );
  }
  if (context.kind === 'listening-extract') {
    return (
      <div className={styles.extract}>
        <p className={styles.situation} lang="en">
          {context.context}
        </p>
        {audio}
        <p className={styles.sentence} lang="en">
          {context.stem}
        </p>
        <OptionGroup
          label="Opciones"
          options={context.options}
          value={value?.choice}
          correct={result?.correctAnswer?.choice}
          graded={Boolean(result)}
          disabled={disabled}
          onSelect={(choice) => onChange({ choice })}
        />
      </div>
    );
  }
  const parts = splitGaps(context.sentence);
  return (
    <div className={styles.gapQuestion}>
      <p className={styles.sentence} lang="en">
        {parts.map((part, index) => {
          if ('text' in part) return <Fragment key={index}>{part.text}</Fragment>;
          if (context.kind === 'gap-choice') {
            const chosen = value?.choice;
            return (
              <span key={index} className={styles.blank} aria-label="hueco">
                {chosen != null ? context.options[chosen] : '____'}
              </span>
            );
          }
          return (
            <GapInput
              key={index}
              n={n}
              value={value?.text ?? ''}
              result={result}
              current={!result}
              stem={context.kind === 'gap-stem' ? context.stem : undefined}
              disabled={disabled}
              onChange={(text) => onChange({ text })}
              onEnter={onEnter}
            />
          );
        })}
      </p>
      {context.kind === 'gap-choice' && (
        <OptionGroup
          label="Opciones"
          options={context.options}
          value={value?.choice}
          correct={result?.correctAnswer?.choice}
          graded={Boolean(result)}
          disabled={disabled}
          onSelect={(choice) => onChange({ choice })}
        />
      )}
    </div>
  );
}
