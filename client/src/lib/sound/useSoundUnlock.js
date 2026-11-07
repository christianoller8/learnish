import { useEffect } from 'react';
import { soundEngine } from './instance.js';

/**
 * Unlocks the audio context on the first user gesture (browsers refuse audio before one). The shell mounts it
 * once; until then `play()` is silent. Listeners are removed after the first pointerdown or keydown.
 * @param {{ unlock: () => void }} [engine]  injectable for tests
 */
export function useSoundUnlock(engine = soundEngine) {
  useEffect(() => {
    const events = ['pointerdown', 'keydown'];
    const unlock = () => {
      engine.unlock();
      for (const name of events) window.removeEventListener(name, unlock, true);
    };
    for (const name of events) window.addEventListener(name, unlock, true);
    return () => {
      for (const name of events) window.removeEventListener(name, unlock, true);
    };
  }, [engine]);
}
