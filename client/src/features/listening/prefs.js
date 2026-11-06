/** Listening preferences, saved from Settings in localStorage (never throws: storage may be blocked). */
export const VOICE_KEY = 'learnish.listening.voice';
export const RATE_KEY = 'learnish.listening.rate';
export const RATES = [0.85, 1];

function read(key) {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

/**
 * @returns {{ voiceURI: string, rate: number }}  `voiceURI` is '' for "automatic"; rate is 0.85 or 1
 */
export function readListeningPrefs() {
  const rate = Number(read(RATE_KEY));
  return { voiceURI: read(VOICE_KEY) ?? '', rate: RATES.includes(rate) ? rate : 1 };
}
