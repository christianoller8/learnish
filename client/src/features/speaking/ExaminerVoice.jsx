import { useEffect, useMemo, useState } from 'react';
import { Button } from '../../design/index.js';
import { buildQueue, createSpeechPlayer } from '../../lib/speech/tts.js';
import { useVoices } from '../../lib/speech/useVoices.js';

/**
 * "Escuchar al examinador": reads the examiner's words with the speech engine (female voice by default).
 * Without a voice the button is simply absent: the text is always on screen.
 * @param {{ lines: { speaker?: string, voice?: 'female'|'male', text: string }[], label?: string, size?: 'sm'|'md' }} props
 */
export function ExaminerVoice({ lines, label = 'Escuchar al examinador', size = 'sm' }) {
  const voices = useVoices();
  const [playing, setPlaying] = useState(false);
  const player = useMemo(() => createSpeechPlayer({ onState: (state) => setPlaying(state.status === 'playing') }), []);
  useEffect(() => () => player.stop(), [player]);

  if (!voices.supported || voices.picked.quality === 'none') return null;
  const turns = lines.map((line) => ({ speaker: line.speaker ?? 'Examiner', voice: line.voice ?? 'female', text: line.text }));
  return (
    <Button
      variant="secondary"
      size={size}
      icon={playing ? 'stop' : 'volume'}
      onClick={() => (playing ? player.stop() : player.play(buildQueue(turns, voices.picked, { rate: voices.rate })))}
    >
      {playing ? 'Parar' : label}
    </Button>
  );
}
