import { act, renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { errorKind, initialRecorderState, pickMimeType, recorderErrorMessage, recorderReducer, useRecorder } from './recorder.js';

describe('pickMimeType', () => {
  it('prefers webm/opus, then ogg/opus, then mp4', () => {
    expect(pickMimeType(() => true)).toBe('audio/webm;codecs=opus');
    expect(pickMimeType((t) => t !== 'audio/webm;codecs=opus')).toBe('audio/ogg;codecs=opus');
    expect(pickMimeType((t) => t === 'audio/mp4')).toBe('audio/mp4');
  });
  it('returns null when nothing is supported or the check is missing', () => {
    expect(pickMimeType(() => false)).toBeNull();
    expect(pickMimeType(undefined)).toBeNull();
  });
});

describe('recorderReducer', () => {
  const run = (events, start = initialRecorderState) => events.reduce((state, event) => recorderReducer(state, event), start);

  it('goes idle -> requesting -> recording -> stopping -> ready', () => {
    expect(run([{ type: 'request' }]).status).toBe('requesting');
    expect(run([{ type: 'request' }, { type: 'granted' }]).status).toBe('recording');
    expect(run([{ type: 'request' }, { type: 'granted' }, { type: 'stop' }]).status).toBe('stopping');
    const ready = run([{ type: 'request' }, { type: 'granted' }, { type: 'stop' }, { type: 'stopped', blob: 'B', durationMs: 4200 }]);
    expect(ready).toMatchObject({ status: 'ready', blob: 'B', durationMs: 4200, error: null });
  });

  it('turns a denied permission into an error state that can be retried', () => {
    const failed = run([{ type: 'request' }, { type: 'error', kind: 'denied' }]);
    expect(failed).toMatchObject({ status: 'error', error: 'denied' });
    expect(recorderReducer(failed, { type: 'request' }).status).toBe('requesting');
    expect(recorderReducer(failed, { type: 'reset' })).toEqual(initialRecorderState);
  });

  it('fails while recording without keeping a blob', () => {
    const failed = run([{ type: 'request' }, { type: 'granted' }, { type: 'error', kind: 'failed' }]);
    expect(failed).toMatchObject({ status: 'error', blob: null });
  });

  it('allows a new take after a finished one, dropping the old blob', () => {
    const ready = run([{ type: 'request' }, { type: 'granted' }, { type: 'stop' }, { type: 'stopped', blob: 'B', durationMs: 1000 }]);
    const again = recorderReducer(ready, { type: 'request' });
    expect(again).toMatchObject({ status: 'requesting', blob: null, durationMs: 0 });
    expect(recorderReducer(ready, { type: 'reset' })).toEqual(initialRecorderState);
  });

  it('ignores events that make no sense in the current state', () => {
    expect(recorderReducer(initialRecorderState, { type: 'stop' })).toBe(initialRecorderState);
    expect(recorderReducer(initialRecorderState, { type: 'granted' })).toBe(initialRecorderState);
    const recording = run([{ type: 'request' }, { type: 'granted' }]);
    expect(recorderReducer(recording, { type: 'request' })).toBe(recording);
    expect(recorderReducer(recording, { type: 'stopped', blob: 'x', durationMs: 1 })).toBe(recording);
  });
});

describe('errorKind and messages', () => {
  it('classifies the browser errors', () => {
    expect(errorKind({ name: 'NotAllowedError' })).toBe('denied');
    expect(errorKind({ name: 'SecurityError' })).toBe('denied');
    expect(errorKind({ name: 'NotFoundError' })).toBe('no-device');
    expect(errorKind({ name: 'NotReadableError' })).toBe('busy');
    expect(errorKind(new Error('boom'))).toBe('failed');
    expect(errorKind(null)).toBe('failed');
  });
  it('explains each one in Spanish and says the part can be done without recording', () => {
    expect(recorderErrorMessage('denied')).toMatch(/permiso/);
    expect(recorderErrorMessage('no-device')).toMatch(/micrófono/);
    expect(recorderErrorMessage('unsupported')).toMatch(/no puede grabar/);
    expect(recorderErrorMessage('busy')).toMatch(/otra aplicación/);
    expect(recorderErrorMessage('failed')).toMatch(/grabar/);
  });
});

describe('useRecorder', () => {
  let recorderInstance;
  class FakeRecorder {
    static isTypeSupported = () => true;
    constructor(stream, options) {
      this.stream = stream;
      this.mimeType = options?.mimeType ?? '';
      this.state = 'inactive';
      recorderInstance = this;
    }
    start() {
      this.state = 'recording';
    }
    stop() {
      this.state = 'inactive';
      this.ondataavailable?.({ data: new Blob(['abc'], { type: this.mimeType }) });
      this.onstop?.();
    }
  }
  const track = { stop: vi.fn() };
  const stream = { getTracks: () => [track] };

  beforeEach(() => {
    vi.stubGlobal('MediaRecorder', FakeRecorder);
    Object.defineProperty(navigator, 'mediaDevices', { value: { getUserMedia: vi.fn(async () => stream) }, configurable: true });
    track.stop.mockClear();
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    Object.defineProperty(navigator, 'mediaDevices', { value: undefined, configurable: true });
  });

  it('records, stops and exposes the blob with its duration, releasing the microphone', async () => {
    const { result } = renderHook(() => useRecorder({}));
    expect(result.current.supported).toBe(true);
    await act(async () => {
      await result.current.start();
    });
    expect(result.current.state.status).toBe('recording');
    expect(recorderInstance.mimeType).toBe('audio/webm;codecs=opus');
    await act(async () => {
      result.current.stop();
    });
    await waitFor(() => expect(result.current.state.status).toBe('ready'));
    expect(result.current.state.blob).toBeInstanceOf(Blob);
    expect(result.current.state.blob.type).toBe('audio/webm;codecs=opus');
    expect(result.current.state.durationMs).toBeGreaterThanOrEqual(0);
    expect(track.stop).toHaveBeenCalled();
  });

  it('stops the microphone when the component unmounts while the permission is pending', async () => {
    let grant;
    navigator.mediaDevices.getUserMedia.mockImplementation(() => new Promise((resolve) => (grant = resolve)));
    const created = vi.fn();
    vi.stubGlobal('MediaRecorder', class extends FakeRecorder {
      constructor(...args) {
        super(...args);
        created();
      }
    });
    const { result, unmount } = renderHook(() => useRecorder({}));
    let started;
    act(() => {
      started = result.current.start();
    });
    unmount();
    await act(async () => {
      grant(stream);
      await started;
    });
    expect(track.stop).toHaveBeenCalled();
    expect(created).not.toHaveBeenCalled();
  });

  it('ignores a second start while the first one is still asking for the microphone or recording', async () => {
    let grant;
    navigator.mediaDevices.getUserMedia.mockImplementation(() => new Promise((resolve) => (grant = resolve)));
    const { result } = renderHook(() => useRecorder({}));
    let first;
    let second;
    act(() => {
      first = result.current.start();
      second = result.current.start();
    });
    await act(async () => {
      grant(stream);
      await first;
    });
    expect(await second).toBe(false);
    expect(navigator.mediaDevices.getUserMedia).toHaveBeenCalledTimes(1);
    expect(await act(async () => result.current.start())).toBe(false);
    expect(navigator.mediaDevices.getUserMedia).toHaveBeenCalledTimes(1);
    expect(result.current.state.status).toBe('recording');
  });

  it('reports a denied permission', async () => {
    navigator.mediaDevices.getUserMedia.mockRejectedValue({ name: 'NotAllowedError' });
    const { result } = renderHook(() => useRecorder({}));
    await act(async () => {
      await result.current.start();
    });
    expect(result.current.state).toMatchObject({ status: 'error', error: 'denied' });
  });

  it('is unsupported without MediaRecorder', async () => {
    vi.stubGlobal('MediaRecorder', undefined);
    const { result } = renderHook(() => useRecorder({}));
    expect(result.current.supported).toBe(false);
    await act(async () => {
      await result.current.start();
    });
    expect(result.current.state).toMatchObject({ status: 'error', error: 'unsupported' });
  });

  it('stops by itself at the maximum length', async () => {
    vi.useFakeTimers();
    const { result } = renderHook(() => useRecorder({ maxMs: 5000 }));
    await act(async () => {
      await result.current.start();
    });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(5100);
    });
    expect(result.current.state.status).toBe('ready');
    vi.useRealTimers();
  });
});
