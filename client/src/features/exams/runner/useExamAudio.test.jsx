import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ player: null, voices: null }));

vi.mock('../../../lib/speech/tts.js', () => ({
  buildQueue: (turns, picked, options) => ({ turns, picked, rate: options.rate }),
  createSpeechPlayer: () => mocks.player,
}));
vi.mock('../../../lib/speech/useVoices.js', () => ({ useVoices: () => mocks.voices }));

const { useExamAudio } = await import('./useExamAudio.js');

const segment = (label, extra = {}) => ({ taskIndex: 0, part: 1, label, pass: 1, turns: [], gapAfterMs: 0, ...extra });
const makePlan = () => [segment('uno'), segment('dos')];

function makePlayer() {
  const resolvers = [];
  return {
    resolvers,
    play: vi.fn(() => new Promise((resolve) => resolvers.push(resolve))),
    stop: vi.fn(() => {
      resolvers.splice(0).forEach((resolve) => resolve('stopped'));
    }),
  };
}

const flush = () => act(async () => {});

beforeEach(() => {
  mocks.player = makePlayer();
  mocks.voices = { supported: true, ready: true, picked: { quality: 'en-GB', female: {}, male: {} }, rate: 1 };
});

describe('useExamAudio', () => {
  it('does not restart the current segment when the plan is rebuilt with the same content', async () => {
    const { rerender } = renderHook(({ plan }) => useExamAudio({ plan, enabled: true }), { initialProps: { plan: makePlan() } });
    await flush();
    expect(mocks.player.play).toHaveBeenCalledTimes(1);
    rerender({ plan: makePlan() });
    await flush();
    expect(mocks.player.play).toHaveBeenCalledTimes(1);
    expect(mocks.player.stop).not.toHaveBeenCalled();
  });

  it('does not restart the current segment when the voice or the rate changes, and uses them from the next one', async () => {
    const plan = makePlan();
    const { rerender } = renderHook(() => useExamAudio({ plan, enabled: true }));
    await flush();
    mocks.voices = { ...mocks.voices, picked: { ...mocks.voices.picked }, rate: 1.5 };
    rerender();
    await flush();
    expect(mocks.player.play).toHaveBeenCalledTimes(1);
    expect(mocks.player.stop).not.toHaveBeenCalled();
    await act(async () => mocks.player.resolvers.shift()('ended'));
    await flush();
    expect(mocks.player.play).toHaveBeenCalledTimes(2);
    expect(mocks.player.play.mock.calls[1][0].rate).toBe(1.5);
  });

  it('resumes the interrupted segment after a pause', async () => {
    const plan = makePlan();
    const { rerender } = renderHook(({ enabled }) => useExamAudio({ plan, enabled }), { initialProps: { enabled: true } });
    await flush();
    rerender({ enabled: false });
    await flush();
    rerender({ enabled: true });
    await flush();
    expect(mocks.player.play).toHaveBeenCalledTimes(2);
    expect(mocks.player.play.mock.calls[1][0].turns).toBe(plan[0].turns);
  });

  it('never replays anything when the audio is done and the paper is paused and resumed', async () => {
    const plan = makePlan();
    const { result, rerender } = renderHook(({ enabled }) => useExamAudio({ plan, enabled }), { initialProps: { enabled: true } });
    await flush();
    await act(async () => mocks.player.resolvers.shift()('ended'));
    await flush();
    await act(async () => mocks.player.resolvers.shift()('ended'));
    await flush();
    expect(result.current.status).toBe('done');
    expect(mocks.player.play).toHaveBeenCalledTimes(2);
    rerender({ enabled: false });
    await flush();
    rerender({ enabled: true });
    await flush();
    expect(mocks.player.play).toHaveBeenCalledTimes(2);
    expect(result.current.status).toBe('done');
  });

  it('notifies a segment once: restarting it after a pause does not notify again, the next one does', async () => {
    const plan = makePlan();
    const onSegment = vi.fn();
    const { rerender } = renderHook(({ enabled }) => useExamAudio({ plan, enabled, onSegment }), { initialProps: { enabled: true } });
    await flush();
    expect(onSegment).toHaveBeenCalledTimes(1);
    rerender({ enabled: false });
    await flush();
    rerender({ enabled: true });
    await flush();
    expect(mocks.player.play).toHaveBeenCalledTimes(2);
    expect(onSegment).toHaveBeenCalledTimes(1);
    await act(async () => mocks.player.resolvers.shift()('ended'));
    await flush();
    expect(onSegment).toHaveBeenCalledTimes(2);
    expect(onSegment.mock.calls[1][1]).toBe(1);
  });
});
