import { act, renderHook } from '@testing-library/react';
import { Router } from 'wouter';
import { afterEach, describe, expect, it } from 'vitest';
import { buildRegistry, matchRegistry, specificity } from './registry.js';
import { buildHref, navigate, parseHash, useHashPath } from './hashLocation.js';
import { useQueryParams } from './useQueryParams.js';

afterEach(() => {
  window.location.hash = '';
});

const Dummy = () => null;

describe('parseHash', () => {
  it('splits the path from the query that lives inside the hash', () => {
    expect(parseHash('#/search?q=cond')).toEqual({ path: '/search', search: 'q=cond' });
    expect(parseHash('#/practice/task/rue-p2-001?mode=review&return=%2Fplan')).toEqual({
      path: '/practice/task/rue-p2-001',
      search: 'mode=review&return=%2Fplan',
    });
  });
  it('treats an empty hash as the home route and tolerates missing slashes', () => {
    expect(parseHash('')).toEqual({ path: '/', search: '' });
    expect(parseHash('#')).toEqual({ path: '/', search: '' });
    expect(parseHash('#settings')).toEqual({ path: '/settings', search: '' });
    expect(parseHash('#//plan')).toEqual({ path: '/plan', search: '' });
  });
});

describe('buildHref', () => {
  it('appends only defined query params', () => {
    expect(buildHref('/search', { q: 'a b', page: undefined, x: null })).toBe('/search?q=a+b');
    expect(buildHref('/plan')).toBe('/plan');
  });
});

describe('navigate and useQueryParams', () => {
  it('writes the hash (with query) and notifies listeners', () => {
    const { result } = renderHook(() => useHashPath(), { wrapper: ({ children }) => <Router hook={useHashPath}>{children}</Router> });
    act(() => navigate('/search?q=cond'));
    expect(window.location.hash).toBe('#/search?q=cond');
    expect(result.current[0]).toBe('/search');
  });

  it('replace does not add a history entry and keeps the URL clean of a real search string', () => {
    act(() => navigate('/plan', { replace: true }));
    expect(window.location.hash).toBe('#/plan');
    expect(window.location.search).toBe('');
  });

  it('useQueryParams reads and updates params in the hash', () => {
    window.location.hash = '#/search?q=one';
    const wrapper = ({ children }) => (
      <Router hook={useHashPath} searchHook={useHashPath.searchHook}>
        {children}
      </Router>
    );
    const { result } = renderHook(() => useQueryParams(), { wrapper });
    expect(result.current[0].get('q')).toBe('one');
    act(() => result.current[1]({ q: 'two', mode: 'review' }));
    expect(window.location.hash).toBe('#/search?q=two&mode=review');
    expect(result.current[0].get('q')).toBe('two');
    act(() => result.current[1]({ mode: null }));
    expect(window.location.hash).toBe('#/search?q=two');
  });
});

describe('route registry', () => {
  it('orders routes from most to least specific', () => {
    const registry = buildRegistry({
      './a/routes.js': { routes: [{ path: '/theory/:topicId', component: Dummy, titleEs: 'Teoría' }, { path: '/', component: Dummy, titleEs: 'Inicio' }] },
      './b/routes.js': { routes: [{ path: '/theory', component: Dummy, titleEs: 'Teoría' }, { path: '/practice/task/:taskId', component: Dummy, titleEs: 'Práctica', layout: 'focus' }] },
    });
    expect(registry.map((r) => r.path)).toEqual(['/practice/task/:taskId', '/theory/:topicId', '/theory', '/']);
  });

  it('ignores modules without routes and reports duplicate paths', () => {
    const registry = buildRegistry({ './x.js': {}, './y.js': { routes: [{ path: '/a', component: Dummy }] }, './z.js': { routes: [{ path: '/a', component: Dummy }] } });
    expect(registry).toHaveLength(1);
  });

  it('computes specificity from static segments first', () => {
    expect(specificity('/a/b')).toBeGreaterThan(specificity('/a/:b'));
    expect(specificity('/a/:b')).toBeGreaterThan(specificity('/'));
  });

  it('matches paths including params and returns the layout', () => {
    const registry = buildRegistry({ './a.js': { routes: [{ path: '/practice/task/:taskId', component: Dummy, layout: 'focus' }, { path: '/practice', component: Dummy }] } });
    expect(matchRegistry(registry, '/practice/task/rue-p2-001')).toMatchObject({ route: { layout: 'focus' }, params: { taskId: 'rue-p2-001' } });
    expect(matchRegistry(registry, '/practice').route.path).toBe('/practice');
    expect(matchRegistry(registry, '/nope')).toBeNull();
  });
});
