import { describe, expect, it } from 'vitest';
import { COMPONENT_IDS, COMPONENT_LABELS, COMPONENT_MAX, OBJECTIVE_COMPONENTS, componentOfType, isObjectiveType, paperOfType } from '../../src/domain/components.js';

describe('components', () => {
  it('has the five official components', () => {
    expect(COMPONENT_IDS).toEqual(['reading', 'use-of-english', 'writing', 'listening', 'speaking']);
    expect(COMPONENT_LABELS).toEqual({ reading: 'Reading', 'use-of-english': 'Use of English', writing: 'Writing', listening: 'Listening', speaking: 'Speaking' });
  });

  it('has the raw maximum of each component in a mock', () => {
    expect(COMPONENT_MAX).toEqual({ reading: 42, 'use-of-english': 28, writing: 40, listening: 30, speaking: 60 });
  });

  it('maps task types to components', () => {
    expect(componentOfType('rue.p1')).toBe('reading');
    expect(componentOfType('rue.p5')).toBe('reading');
    expect(componentOfType('rue.p6')).toBe('reading');
    expect(componentOfType('rue.p7')).toBe('reading');
    expect(componentOfType('rue.p2')).toBe('use-of-english');
    expect(componentOfType('rue.p3')).toBe('use-of-english');
    expect(componentOfType('rue.p4')).toBe('use-of-english');
    expect(componentOfType('drill')).toBe('use-of-english');
    expect(componentOfType('writing.p2')).toBe('writing');
    expect(componentOfType('listening.p3')).toBe('listening');
    expect(componentOfType('speaking.p4')).toBe('speaking');
    expect(() => componentOfType('nope')).toThrow(/Unknown task type/);
  });

  it('maps task types to papers', () => {
    expect(paperOfType('rue.p3')).toBe('rue');
    expect(paperOfType('drill')).toBe('rue');
    expect(paperOfType('listening.p1')).toBe('listening');
  });

  it('knows which components are objectively graded', () => {
    expect(OBJECTIVE_COMPONENTS).toEqual(['reading', 'use-of-english', 'listening']);
    expect(isObjectiveType('rue.p1')).toBe(true);
    expect(isObjectiveType('writing.p1')).toBe(false);
    expect(isObjectiveType('speaking.p2')).toBe(false);
  });
});
