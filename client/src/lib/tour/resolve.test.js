import { describe, expect, it } from 'vitest';
import { TOUR_STEPS } from './steps.js';
import { resolveTourSteps, stepPosition } from './resolve.js';

/** A document with the given elements: `[tag selector attribute, value]` pairs become `<div data-… />`. */
function documentWith(attributes) {
  const doc = document.implementation.createHTMLDocument('tour');
  for (const [name, value] of attributes) {
    const el = doc.createElement('div');
    el.setAttribute(name, value);
    doc.body.appendChild(el);
  }
  return doc;
}

const railIds = ['home', 'theory', 'practice', 'exams', 'review', 'flashcards', 'progress', 'achievements', 'settings'];
const desktopDoc = () =>
  documentWith([...railIds.map((id) => ['data-nav', id]), ['data-tour', 'search'], ['data-tour', 'streak'], ['data-tour', 'home-plan'], ['data-tour', 'home-challenges']]);
const mobileDoc = () =>
  documentWith([...['home', 'study', 'review', 'progress', 'more'].map((id) => ['data-tab', id]), ['data-tour', 'search'], ['data-tour', 'streak'], ['data-tour', 'home-plan'], ['data-tour', 'home-challenges']]);

describe('TOUR_STEPS', () => {
  it('has the eleven steps of the spec, in order, plus the two optional Home steps', () => {
    const required = TOUR_STEPS.filter((s) => !s.optional).map((s) => s.title);
    expect(required).toEqual(['Inicio', 'Teoría', 'Práctica', 'Simulacros', 'Repaso', 'Vocabulario', 'Progreso', 'Logros', 'Búsqueda', 'Racha y XP', 'Ajustes']);
    expect(TOUR_STEPS.filter((s) => s.optional).map((s) => s.id)).toEqual(['home-plan', 'home-challenges']);
  });

  it('gives every step a title and Spanish text, with unique ids', () => {
    expect(new Set(TOUR_STEPS.map((s) => s.id)).size).toBe(TOUR_STEPS.length);
    for (const step of TOUR_STEPS) {
      expect(step.title.length).toBeGreaterThan(0);
      expect(step.text.length).toBeGreaterThan(10);
    }
    expect(TOUR_STEPS.find((s) => s.id === 'search').text).toBe('Busca lo que quieras con Ctrl K, aunque lo escribas con erratas.');
  });
});

describe('resolveTourSteps', () => {
  it('resolves every step on desktop when all targets exist', () => {
    const steps = resolveTourSteps(TOUR_STEPS, desktopDoc());
    expect(steps).toHaveLength(13);
    expect(steps[0].selector).toBe('[data-nav="home"]');
    expect(steps[0].element).toBeTruthy();
  });

  it('skips steps whose target is not in the DOM', () => {
    const doc = documentWith([['data-nav', 'home'], ['data-nav', 'theory'], ['data-tour', 'search']]);
    expect(resolveTourSteps(TOUR_STEPS, doc).map((s) => s.id)).toEqual(['home', 'theory', 'search']);
  });

  it('skips the optional Home steps when Home is not on screen', () => {
    const doc = documentWith([...railIds.map((id) => ['data-nav', id]), ['data-tour', 'search'], ['data-tour', 'streak']]);
    const ids = resolveTourSteps(TOUR_STEPS, doc).map((s) => s.id);
    expect(ids).toHaveLength(11);
    expect(ids).not.toContain('home-plan');
  });

  it('uses the tab bar equivalents on mobile', () => {
    const steps = resolveTourSteps(TOUR_STEPS, mobileDoc(), { mobile: true });
    const byId = Object.fromEntries(steps.map((s) => [s.id, s.selector]));
    expect(byId.home).toBe('[data-tab="home"]');
    expect(byId.theory).toBe('[data-tab="study"]');
    expect(byId.exams).toBe('[data-tab="study"]');
    expect(byId.flashcards).toBe('[data-tab="review"]');
    expect(byId.achievements).toBe('[data-tab="progress"]');
    expect(byId.settings).toBe('[data-tab="more"]');
    expect(byId.search).toBe('[data-tour="search"]');
  });

  it('does not find rail targets on mobile (the rail is not the navigation there)', () => {
    const steps = resolveTourSteps(TOUR_STEPS, desktopDoc(), { mobile: true });
    expect(steps.map((s) => s.id)).toEqual(['home-plan', 'home-challenges', 'search', 'streak']);
  });

  it('skips targets the caller says are not visible', () => {
    const steps = resolveTourSteps(TOUR_STEPS, desktopDoc(), { isVisible: (el) => el.getAttribute('data-nav') !== 'exams' });
    expect(steps.map((s) => s.id)).not.toContain('exams');
    expect(steps).toHaveLength(12);
  });
});

describe('stepPosition', () => {
  const steps = [{ id: 'a' }, { id: 'b' }, { id: 'c' }];
  it('gives the 1-based index and the total, and whether it is first or last', () => {
    expect(stepPosition(steps, 'b')).toEqual({ index: 1, number: 2, total: 3, isFirst: false, isLast: false });
    expect(stepPosition(steps, 'a')).toMatchObject({ number: 1, isFirst: true });
    expect(stepPosition(steps, 'c')).toMatchObject({ number: 3, isLast: true });
  });
  it('falls back to the first step for an unknown id', () => {
    expect(stepPosition(steps, 'zzz')).toMatchObject({ index: 0, number: 1 });
  });
  it('handles an empty list', () => {
    expect(stepPosition([], 'a')).toEqual({ index: 0, number: 0, total: 0, isFirst: true, isLast: true });
  });
});
