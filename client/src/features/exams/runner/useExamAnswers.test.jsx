import { QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiProvider } from '../../../lib/api/ApiProvider.jsx';
import { createQueryClient } from '../../../lib/query/queryClient.js';
import { useExamAnswers } from './useExamAnswers.js';

function setup(api, initial = {}) {
  const wrapper = ({ children }) => (
    <QueryClientProvider client={createQueryClient()}>
      <ApiProvider client={api}>{children}</ApiProvider>
    </QueryClientProvider>
  );
  return renderHook(() => useExamAnswers({ sessionId: 4, initial }), { wrapper });
}

describe('useExamAnswers', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('starts from the saved answers', () => {
    const { result } = setup({ saveExamAnswers: vi.fn() }, { 'a.1': { choice: 2 } });
    expect(result.current.answers).toEqual({ 'a.1': { choice: 2 } });
  });

  it('saves the changed answers together 0.8 s after the last change', async () => {
    const api = { saveExamAnswers: vi.fn(async () => ({ saved: 2 })) };
    const { result } = setup(api);
    act(() => result.current.setAnswer('a.1', { choice: 0 }));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(500);
    });
    act(() => result.current.setAnswer('a.2', { text: 'to' }));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(700);
    });
    expect(api.saveExamAnswers).not.toHaveBeenCalled();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(200);
    });
    expect(api.saveExamAnswers).toHaveBeenCalledTimes(1);
    expect(api.saveExamAnswers).toHaveBeenCalledWith(4, [
      { questionId: 'a.1', response: { choice: 0 } },
      { questionId: 'a.2', response: { text: 'to' } },
    ]);
  });

  it('flush sends at once and does not resend what is saved', async () => {
    const api = { saveExamAnswers: vi.fn(async () => ({ saved: 1 })) };
    const { result } = setup(api);
    act(() => result.current.setAnswer('a.1', { choice: 1 }));
    await act(async () => {
      await result.current.flush();
    });
    expect(api.saveExamAnswers).toHaveBeenCalledTimes(1);
    await act(async () => {
      await result.current.flush();
      await vi.advanceTimersByTimeAsync(5000);
    });
    expect(api.saveExamAnswers).toHaveBeenCalledTimes(1);
  });

  it('keeps the answers and retries when the server fails', async () => {
    const api = { saveExamAnswers: vi.fn().mockRejectedValueOnce(new Error('sin red')).mockResolvedValue({ saved: 1 }) };
    const { result } = setup(api);
    act(() => result.current.setAnswer('a.1', { choice: 3 }));
    await act(async () => {
      await result.current.flush().catch(() => {});
    });
    expect(result.current.offline).toBe(true);
    expect(result.current.answers['a.1']).toEqual({ choice: 3 });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(5100);
    });
    expect(api.saveExamAnswers).toHaveBeenCalledTimes(2);
    expect(result.current.offline).toBe(false);
  });
});
