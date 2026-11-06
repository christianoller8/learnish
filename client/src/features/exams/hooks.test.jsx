import { QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { ApiProvider } from '../../lib/api/ApiProvider.jsx';
import { createQueryClient } from '../../lib/query/queryClient.js';
import { useExamTasks } from './hooks.js';

describe('useExamTasks', () => {
  it('keeps the same data array between renders so downstream plans and effects stay stable', async () => {
    const api = { getTask: vi.fn(async (id) => ({ task: { id, type: 'listening.p2', questions: [{ id: `${id}.1` }] }, progress: {} })) };
    const client = createQueryClient();
    const wrapper = ({ children }) => (
      <QueryClientProvider client={client}>
        <ApiProvider client={api}>{children}</ApiProvider>
      </QueryClientProvider>
    );
    const { result, rerender } = renderHook(() => useExamTasks(['a', 'b']), { wrapper });
    await waitFor(() => expect(result.current.data).not.toBeNull());
    const first = result.current.data;
    expect(first.map((t) => t.id)).toEqual(['a', 'b']);
    rerender();
    rerender();
    expect(result.current.data).toBe(first);
  });
});
