import { useCallback } from 'react';
import { isCelebrationHeld } from '../celebrations/bus.js';
import { useProfile } from '../query/hooks.js';
import { isReducedMotion } from '../theme/preferences.js';
import { soundEngine } from './instance.js';
import { CELEBRATION_SOUNDS } from './recipes.js';

/** Minimum gap between two celebration sounds. */
export const CELEBRATION_GAP_MS = 1500;

let lastCelebrationAt = -Infinity;

/** Test helper: forgets the last celebration sound. */
export function resetSoundThrottle() {
  lastCelebrationAt = -Infinity;
}

/**
 * Sounds for the current profile. `play(name)` is silent when the profile has sounds off, the tab is hidden,
 * celebrations are held (mock exam in progress) or another celebration sound played less than 1.5 s ago.
 * Answer sounds (`correct`, `partial`, `wrong`) are never rate-limited because they carry information.
 *
 * @returns {{ enabled: boolean, play: (name: string) => void }}
 */
export function useSound() {
  const { data: profile } = useProfile();
  const enabled = profile?.sounds === true;

  const play = useCallback(
    (name) => {
      if (!enabled) return;
      if (typeof document !== 'undefined' && document.hidden) return;
      if (isCelebrationHeld()) return;
      const celebration = CELEBRATION_SOUNDS.includes(name);
      const now = Date.now();
      if (celebration && now - lastCelebrationAt < CELEBRATION_GAP_MS) return;
      const played = soundEngine.play(name, { reduced: isReducedMotion() });
      if (played && celebration) lastCelebrationAt = now;
    },
    [enabled],
  );

  return { enabled, play };
}
