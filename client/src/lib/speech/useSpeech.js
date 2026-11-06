import { useCallback, useEffect, useMemo, useState } from 'react';
import { buildQueue, createSpeechPlayer } from './tts.js';
import { useVoices } from './useVoices.js';

/**
 * Text ready for the synthesizer: no markdown emphasis (`*`, `**`) and no gap markers (`___`).
 * @param {unknown} text
 */
export function cleanSpeechText(text) {
  return String(text ?? '')
    .replace(/_{2,}/g, ' ')
    .replace(/\*+/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * One-shot speech for words and short texts (flashcards, theory examples). Uses the voices and the rate
 * saved in Settings; starting any other speech player stops this one.
 *
 * `speak()` resolves with `'ended'`, `'stopped'` or `'error'`.
 *
 * @returns {{
 *   supported: boolean, ready: boolean, available: boolean, speaking: boolean,
 *   speak: (text: string, options?: { voice?: 'female'|'male', rate?: number }) => Promise<'ended'|'stopped'|'error'>,
 *   stop: () => void,
 * }}
 */
export function useSpeech() {
  const { supported, ready, picked, rate: savedRate } = useVoices();
  const [speaking, setSpeaking] = useState(false);

  const player = useMemo(
    () =>
      createSpeechPlayer({
        onState: (state) => setSpeaking(state.status === 'playing'),
      }),
    [],
  );

  useEffect(() => () => player.stop(), [player]);

  const speak = useCallback(
    (text, { voice = 'female', rate } = {}) => {
      const clean = cleanSpeechText(text);
      if (!supported) return Promise.resolve(/** @type {'error'} */ ('error'));
      if (!clean) return Promise.resolve(/** @type {'ended'} */ ('ended'));
      const queue = buildQueue([{ speaker: voice, voice, text: clean }], picked, { rate: rate ?? savedRate });
      return player.play(queue);
    },
    [player, supported, picked, savedRate],
  );

  const stop = useCallback(() => player.stop(), [player]);

  return { supported, ready, available: supported && picked.quality !== 'none', speaking, speak, stop };
}
