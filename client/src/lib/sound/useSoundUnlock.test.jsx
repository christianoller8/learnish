import { render } from '@testing-library/react';
import { fireEvent } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { useSoundUnlock } from './useSoundUnlock.js';

function Probe({ engine }) {
  useSoundUnlock(engine);
  return null;
}

describe('useSoundUnlock', () => {
  it('does nothing until the first gesture', () => {
    const engine = { unlock: vi.fn() };
    render(<Probe engine={engine} />);
    expect(engine.unlock).not.toHaveBeenCalled();
  });

  it('unlocks on the first pointerdown, once', () => {
    const engine = { unlock: vi.fn() };
    render(<Probe engine={engine} />);
    fireEvent.pointerDown(document.body);
    fireEvent.pointerDown(document.body);
    fireEvent.keyDown(document.body, { key: 'a' });
    expect(engine.unlock).toHaveBeenCalledTimes(1);
  });

  it('unlocks on the first keydown too', () => {
    const engine = { unlock: vi.fn() };
    render(<Probe engine={engine} />);
    fireEvent.keyDown(document.body, { key: 'a' });
    expect(engine.unlock).toHaveBeenCalledTimes(1);
  });

  it('removes its listeners on unmount', () => {
    const engine = { unlock: vi.fn() };
    const { unmount } = render(<Probe engine={engine} />);
    unmount();
    fireEvent.pointerDown(document.body);
    expect(engine.unlock).not.toHaveBeenCalled();
  });
});
