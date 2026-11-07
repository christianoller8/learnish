// Pure parts of "Explain this mistake" (MEJORAS R10): cache key, key hash and the input Claude receives.
import { describe, expect, it } from 'vitest';
import { gradeAnswer } from '../../src/domain/grading.js';
import { buildExplainInput, keyHash, responseKey, trimToSentence } from '../../src/domain/explain.js';
import { normalize } from '../../src/domain/text.js';
import { createFakeAdapters } from '../fakes/index.js';

const { adapters } = createFakeAdapters();

/** ExplainInput of a wrong (or partly wrong) answer to question `n` of a fixture task. */
function inputFor(taskId, n, response) {
  const task = adapters.content.getTask(taskId);
  const question = adapters.content.getQuestion(`${taskId}.${n}`);
  const grade = gradeAnswer(question, response);
  return { task, question, grade, input: buildExplainInput({ task, question, attempt: { response, score: grade.score, maxScore: grade.maxScore }, grade }) };
}

describe('responseKey', () => {
  it('uses the index for choices', () => {
    expect(responseKey('choice', { choice: 2 })).toBe('choice:2');
    expect(responseKey('choice', { choice: -1 })).toBe('choice:-1');
    expect(responseKey('choice', {})).toBe('choice:-1');
    expect(responseKey('choice', null)).toBe('choice:-1');
  });

  it('uses the normalised text for typed answers', () => {
    expect(responseKey('text', { text: "  Don't  COLOUR " })).toBe(`text:${normalize("Don't colour")}`);
    expect(responseKey('kwt', { text: 'is said to be' })).toBe('text:is said to be');
    expect(responseKey('text', { text: '   ' })).toBe('text:');
    expect(responseKey('text', {})).toBe('text:');
  });

  it('gives one key to answers the grader sees as the same', () => {
    expect(responseKey('text', { text: 'Colour' })).toBe(responseKey('text', { text: 'color!' }));
  });
});

describe('keyHash', () => {
  const question = { key: { kind: 'choice', answer: 1, optionCount: 4 }, explanationEs: 'Porque sí, y con motivos suficientes.' };

  it('is 16 hex characters and stable', () => {
    expect(keyHash(question)).toMatch(/^[0-9a-f]{16}$/);
    expect(keyHash(question)).toBe(keyHash({ ...question }));
  });

  it('changes with the key and with the explanation', () => {
    expect(keyHash({ ...question, key: { ...question.key, answer: 2 } })).not.toBe(keyHash(question));
    expect(keyHash({ ...question, explanationEs: 'Otra explicación distinta de la anterior.' })).not.toBe(keyHash(question));
  });

  it('ignores everything else about the question', () => {
    expect(keyHash({ ...question, id: 'x.1', tags: ['a'], evidence: 'e' })).toBe(keyHash(question));
  });
});

describe('trimToSentence', () => {
  it('leaves short text alone', () => {
    expect(trimToSentence('Una frase corta.', 600)).toBe('Una frase corta.');
  });

  it('cuts long text at the last sentence end that fits', () => {
    const text = `${'Primera frase de relleno. '.repeat(30)}Última.`;
    const out = trimToSentence(text, 100);
    expect(out.length).toBeLessThanOrEqual(100);
    expect(out.endsWith('.')).toBe(true);
    expect(text.startsWith(out)).toBe(true);
  });

  it('cuts at the limit when there is no sentence end', () => {
    expect(trimToSentence('x'.repeat(700), 600)).toHaveLength(600);
  });

  it('trims spaces and tolerates non-strings', () => {
    expect(trimToSentence('  hola  ', 600)).toBe('hola');
    expect(trimToSentence(undefined, 600)).toBe('');
  });
});

describe('buildExplainInput', () => {
  it('gives a multiple-choice cloze the gap sentence with its options and the picked option as text', () => {
    const { question, grade, input } = inputFor('rue-p1-001', 1, { choice: 3 });
    expect(input).toMatchObject({
      taskType: 'rue.p1',
      component: 'reading',
      format: 'choice',
      score: 0,
      maxScore: 1,
      reason: null,
      explanationEs: question.explanationEs,
    });
    expect(input.instructions).toMatch(/gap/);
    expect(input.context.sentence).toContain('{{1}}');
    expect(input.context.options).toEqual(question.context.options);
    expect(input.responseText).toBe(`D) ${question.context.options[3]}`);
    expect(input.correctAnswers).toEqual([`${'ABCD'[grade.correctAnswer.choice]}) ${question.context.options[grade.correctAnswer.choice]}`]);
    expect(input.question).toEqual({ n: 1 });
  });

  it('leaves the response empty when nothing was picked', () => {
    expect(inputFor('rue-p1-001', 1, { choice: -1 }).input.responseText).toBe('');
  });

  it('gives an open cloze the sentence and the typed text, with every accepted answer', () => {
    const { question, input } = inputFor('rue-p2-001', 1, { text: 'wrong' });
    expect(input.format).toBe('text');
    expect(input.context).toEqual({ sentence: question.context.sentence });
    expect(input.responseText).toBe('wrong');
    expect(input.correctAnswers).toEqual(question.key.answers);
  });

  it('adds the root word of a word-formation gap', () => {
    const { question, input } = inputFor('rue-p3-001', 1, { text: 'zzz' });
    expect(input.context).toEqual({ sentence: question.context.sentence, stem: question.context.stem });
  });

  it('gives a key word transformation the sentence, the keyword and the frame, and the reason of the grading', () => {
    const { question, input } = inputFor('rue-p4-001', 1, { text: 'is necessary for you' });
    expect(input.context).toEqual({ sentence: question.context.sentence, keyword: 'NEED', before: question.context.before, after: question.context.after });
    expect(input.reason).toBe('keyword_missing');
    expect(input.correctAnswers).toEqual(question.key.answers);
    expect(input.maxScore).toBe(2);
  });

  it('caps the list of correct answers at ten', () => {
    const task = adapters.content.getTask('rue-p2-001');
    const base = adapters.content.getQuestion('rue-p2-001.1');
    const question = { ...base, key: { ...base.key, answers: Array.from({ length: 14 }, (_, i) => `word${i}`) } };
    const grade = gradeAnswer(question, { text: 'zzz' });
    const input = buildExplainInput({ task, question, attempt: { response: { text: 'zzz' }, score: 0, maxScore: 1 }, grade });
    expect(input.correctAnswers).toHaveLength(10);
  });

  it('gives Reading Part 5 the passage, the stem, the options and the evidence', () => {
    const { task, question, input } = inputFor('rue-p5-001', 1, { choice: 1 });
    expect(input.taskType).toBe('rue.p5');
    expect(input.context.passage).toBe(task.publicPayload.text.join('\n\n'));
    expect(input.context.evidence).toBe(question.evidence);
    expect(input.question).toEqual({ n: 1, stem: task.publicPayload.questions[0].stem, options: task.publicPayload.questions[0].options });
    expect(input.responseText).toBe(`B) ${task.publicPayload.questions[0].options[1]}`);
    expect(input.correctAnswers).toEqual([`A) ${task.publicPayload.questions[0].options[0]}`]);
  });

  it('gives Reading Part 6 the paragraph of the gap and the candidate sentences', () => {
    const { task, input } = inputFor('rue-p6-001', 2, { choice: 6 });
    expect(input.context.sentences).toEqual(task.publicPayload.sentences);
    expect(input.context.passage).toContain('{{2}}');
    expect(input.context.passage).not.toMatch(/\{\{(?!2\})/);
    expect(input.responseText).toBe(`G) ${task.publicPayload.sentences[6]}`);
  });

  it('gives Reading Part 7 the statement, the evidence and the sections as options', () => {
    const { task, question, input } = inputFor('rue-p7-001', 1, { choice: 2 });
    const sections = task.publicPayload.sections;
    expect(input.question).toEqual({ n: 1, stem: task.publicPayload.questions[0].prompt, options: sections.map((s) => s.title) });
    expect(input.context.evidence).toBe(question.evidence);
    expect(input.responseText).toBe(`C) ${sections[2].title}`);
    expect(input.correctAnswers).toEqual([`A) ${sections[0].title}`]);
  });

  it('gives a Listening Part 1 extract its setting, question, options and script without voices', () => {
    const { question, input } = inputFor('listening-p1-001', 1, { choice: 0 });
    expect(input.taskType).toBe('listening.p1');
    expect(input.context).toMatchObject({ sentence: question.context.context, stem: question.context.stem, options: question.context.options });
    expect(input.context.script).toEqual(question.context.script.map(({ speaker, text }) => ({ speaker, text })));
  });

  it('gives Listening Part 2 the whole script', () => {
    const { task, input } = inputFor('listening-p2-001', 1, { text: 'zzz' });
    expect(input.context.script).toEqual(task.publicPayload.script.map(({ speaker, text }) => ({ speaker, text })));
  });

  it('gives Listening Part 3 the speaker, its script and the shared options', () => {
    const { task, input } = inputFor('listening-p3-001', 1, { choice: 0 });
    expect(input.context.script).toEqual(task.publicPayload.questions[0].script.map(({ speaker, text }) => ({ speaker, text })));
    expect(input.question.options).toEqual(task.publicPayload.options);
    expect(input.question.stem).toBe(task.publicPayload.questions[0].speakerLabel);
    expect(input.responseText).toBe(`A) ${task.publicPayload.options[0]}`);
  });

  it('gives Listening Part 4 the interview, the question and its options', () => {
    const { task, input } = inputFor('listening-p4-001', 1, { choice: 0 });
    expect(input.question).toEqual({ n: 1, stem: task.publicPayload.questions[0].stem, options: task.publicPayload.questions[0].options });
    expect(input.context.script.length).toBe(task.publicPayload.script.length);
  });

  it('works for the multiple-choice items of a mini-test', () => {
    const { question, input } = inputFor('mt-conditionals', 1, { choice: 0 });
    expect(input.taskType).toBe('drill');
    expect(input.context.options).toEqual(question.context.options);
  });
});
