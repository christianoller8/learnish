import { describe, expect, it, vi } from 'vitest';
import { ApiError } from '../api/errors.js';
import { createErrorReporter } from './reporter.js';

const makeApi = () => ({ reportClientError: vi.fn().mockResolvedValue(null) });

describe('error reporter', () => {
  it('sends message, stack and route only, truncated to the server limits', () => {
    const api = makeApi();
    const reporter = createErrorReporter({ api, getRoute: () => '/practice/task/x' });
    const error = new Error('x'.repeat(3000));
    error.stack = 's'.repeat(9000);
    reporter.report(error);
    expect(api.reportClientError).toHaveBeenCalledTimes(1);
    const sent = api.reportClientError.mock.calls[0][0];
    expect(Object.keys(sent).sort()).toEqual(['message', 'route', 'stack']);
    expect(sent.message).toHaveLength(2000);
    expect(sent.stack).toHaveLength(8000);
    expect(sent.route).toBe('/practice/task/x');
  });

  it('accepts plain strings and unknown values', () => {
    const api = makeApi();
    const reporter = createErrorReporter({ api });
    reporter.report('boom');
    reporter.report({ weird: true });
    expect(api.reportClientError.mock.calls[0][0].message).toBe('boom');
    expect(api.reportClientError.mock.calls[1][0].message).toBe('Error desconocido');
  });

  it('reports at most 10 errors per session', () => {
    const api = makeApi();
    const reporter = createErrorReporter({ api });
    for (let i = 0; i < 15; i += 1) reporter.report(new Error(`e${i}`));
    expect(api.reportClientError).toHaveBeenCalledTimes(10);
  });

  it('ignores API errors caused by a missing server and repeated identical errors', () => {
    const api = makeApi();
    const reporter = createErrorReporter({ api });
    reporter.report(new ApiError(0, 'NETWORK', 'down'));
    reporter.report(new Error('same'));
    reporter.report(new Error('same'));
    expect(api.reportClientError).toHaveBeenCalledTimes(1);
  });

  it('never throws, even if the request fails synchronously or rejects', async () => {
    const api = { reportClientError: vi.fn(() => Promise.reject(new Error('offline'))) };
    const reporter = createErrorReporter({ api });
    expect(() => reporter.report(new Error('a'))).not.toThrow();
    const throwing = { reportClientError: () => { throw new Error('sync'); } };
    expect(() => createErrorReporter({ api: throwing }).report(new Error('b'))).not.toThrow();
    await Promise.resolve();
  });

  it('installs global handlers and removes them', () => {
    const api = makeApi();
    const reporter = createErrorReporter({ api });
    const uninstall = reporter.install(window);
    window.dispatchEvent(new ErrorEvent('error', { message: 'global', error: new Error('global') }));
    expect(api.reportClientError).toHaveBeenCalledTimes(1);
    const rejection = new Event('unhandledrejection');
    rejection.reason = new Error('rejected');
    window.dispatchEvent(rejection);
    expect(api.reportClientError).toHaveBeenCalledTimes(2);
    uninstall();
    window.addEventListener('error', (e) => e.preventDefault(), { once: true });
    window.dispatchEvent(new ErrorEvent('error', { message: 'later', error: new Error('later') }));
    expect(api.reportClientError).toHaveBeenCalledTimes(2);
  });
});
