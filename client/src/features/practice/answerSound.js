/**
 * Sound for the grade of an answer (R14): `correct`, `partial` or `wrong`. A batch checked at once (written
 * gaps) makes one sound: all right is `correct`, none right nor partial is `wrong`, anything else `partial`.
 * @param {{ correct: boolean, partial: boolean }[] | undefined} results
 * @returns {'correct'|'partial'|'wrong'|null}
 */
export function soundForResults(results) {
  if (!results?.length) return null;
  if (results.every((r) => r.correct)) return 'correct';
  if (results.every((r) => !r.correct && !r.partial)) return 'wrong';
  return 'partial';
}
