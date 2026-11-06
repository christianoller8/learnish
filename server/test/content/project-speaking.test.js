import { describe, expect, it } from 'vitest';
import { projectContent } from '../../src/content-schema/project.js';
import { validateContent } from '../../src/content-schema/validate.js';
import { fixtureFiles } from './helpers.js';

const bundle = projectContent(validateContent(fixtureFiles()).valid);
const task = (id) => bundle.tasks.find((t) => t.id === id);

describe('projectContent: tasks whose questions are plain strings (Speaking)', () => {
  it.each(['speaking-p1-001', 'speaking-p4-001', 'mock1-speaking-p1'])('%s has no question ids', (id) => {
    expect(task(id).questionIds).toEqual([]);
    expect(bundle.questions.filter((q) => q.taskId === id)).toEqual([]);
  });

  it('keeps the strings untouched in the public payload', () => {
    expect(task('speaking-p1-001').publicPayload.questions).toEqual(task('speaking-p1-001').publicPayload.questions.map((q) => String(q)));
    expect(task('speaking-p1-001').publicPayload.questions[0]).toBe('What do you like doing in your free time?');
    expect(task('speaking-p4-001').publicPayload.questions).toHaveLength(4);
    expect(typeof task('speaking-p4-001').publicPayload.questions[0]).toBe('string');
  });

  it('never produces an undefined id', () => {
    expect(JSON.stringify(bundle.tasks.map((t) => t.questionIds))).not.toContain('undefined');
  });
});
