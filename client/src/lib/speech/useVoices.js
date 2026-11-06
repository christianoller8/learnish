import { useEffect, useMemo, useState } from 'react';
import { readListeningPrefs } from './prefs.js';
import { pickVoices } from './tts.js';

/**
 * English voices for Listening. Browsers load voices asynchronously (`voiceschanged`), so `ready` becomes
 * true when voices arrive or after a short wait, whichever comes first.
 * @returns {{ supported: boolean, ready: boolean, picked: ReturnType<typeof pickVoices>, rate: number }}
 */
export function useVoices() {
  const synth = typeof window !== 'undefined' ? window.speechSynthesis : undefined;
  const supported = Boolean(synth && typeof window.SpeechSynthesisUtterance !== 'undefined');
  const [voices, setVoices] = useState(() => (supported ? synth.getVoices() : []));
  const [waited, setWaited] = useState(false);
  const prefs = useMemo(() => readListeningPrefs(), []);

  useEffect(() => {
    if (!supported) return undefined;
    const load = () => setVoices(synth.getVoices());
    load();
    synth.addEventListener?.('voiceschanged', load);
    const timer = setTimeout(() => setWaited(true), 1500);
    return () => {
      synth.removeEventListener?.('voiceschanged', load);
      clearTimeout(timer);
    };
  }, [supported, synth]);

  const picked = useMemo(() => pickVoices(voices, prefs.voiceURI), [voices, prefs.voiceURI]);
  return { supported, ready: !supported || voices.length > 0 || waited, picked, rate: prefs.rate };
}
