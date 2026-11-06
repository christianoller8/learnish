import { useEffect, useRef } from 'react';

/** True when the keyboard event comes from a text field (shortcuts must not hijack typing). */
export function isTypingTarget(target) {
  if (!target || !(target instanceof Element)) return false;
  return Boolean(target.closest('input, textarea, select, [contenteditable="true"]'));
}

/**
 * Player keyboard (ARCHITECTURE §8.13): `1`-`9` or `A`-`H` pick an option of the current choice question,
 * `←`/`→` move between questions, `F` marks (exam). Keys are instant: no animation is tied to them.
 * Ignored while typing in a field, with a modifier or inside an open dialog.
 *
 * @param {{ enabled?: boolean, questions: { id: string, format: string, optionCount?: number }[], current: number, results: Record<string, any>,
 *   onPick: (questionId: string, index: number) => void, onMove: (index: number) => void, onMark?: (questionId: string) => void }} options
 */
export function useQuestionKeys({ enabled = true, questions, current, results, onPick, onMove, onMark }) {
  const latest = useRef({ questions, current, results, onPick, onMove, onMark });
  useEffect(() => {
    latest.current = { questions, current, results, onPick, onMove, onMark };
  });

  useEffect(() => {
    if (!enabled) return undefined;
    const onKeyDown = (event) => {
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      if (isTypingTarget(event.target) || document.querySelector('dialog[open]')) return;
      const { questions: qs, current: index, results: graded, onPick: pick, onMove: move, onMark: mark } = latest.current;
      const question = qs[index];
      if (!question) return;

      if (event.key === 'ArrowRight' && index < qs.length - 1) {
        event.preventDefault();
        move(index + 1);
        return;
      }
      if (event.key === 'ArrowLeft' && index > 0) {
        event.preventDefault();
        move(index - 1);
        return;
      }
      const hasOptionF = question.format === 'choice' && (question.optionCount ?? 0) > 5;
      if ((event.key === 'f' || event.key === 'F') && mark && !hasOptionF) {
        event.preventDefault();
        mark(question.id);
        return;
      }
      if (question.format !== 'choice' || graded[question.id]) return;
      let option = -1;
      if (/^[1-9]$/.test(event.key)) option = Number(event.key) - 1;
      else if (/^[a-hA-H]$/.test(event.key)) option = event.key.toLowerCase().charCodeAt(0) - 97;
      if (option >= 0 && option < (question.optionCount ?? 0)) {
        event.preventDefault();
        pick(question.id, option);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [enabled]);
}
