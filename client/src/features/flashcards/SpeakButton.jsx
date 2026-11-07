import { useEffect, useRef, useState } from 'react';
import { useSpeech } from '../../lib/speech/index.js';
import { Button } from '../../design/ui/Button.jsx';
import { Tooltip } from '../../design/ui/Tooltip.jsx';

const NO_VOICE = 'No hay ninguna voz inglesa instalada';

/**
 * Speaker button for words and examples (R2). Reads `text` with the voice and speed saved in Settings;
 * pressing it again while it sounds stops it, and starting another one stops this one (the speech engine
 * keeps a single audio at a time). Disabled, with an explanation, when no English voice exists.
 * `speech` lets a parent share one `useSpeech()` between many buttons.
 * @param {{ text: string, label: string, speech?: ReturnType<typeof useSpeech>, size?: 'sm'|'md', className?: string }} props
 */
export function SpeakButton({ text, label, speech, size = 'sm', className }) {
  const own = useSpeech();
  const { available, speak, stop } = speech ?? own;
  const [active, setActive] = useState(false);
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  const onClick = () => {
    if (active) {
      stop();
      return;
    }
    setActive(true);
    Promise.resolve(speak(text)).then(() => alive.current && setActive(false));
  };
  const button = (
    <Button variant="ghost" size={size} icon="volume" disabled={!available} aria-pressed={available ? active : undefined} className={className} onClick={onClick}>
      {label}
    </Button>
  );
  return available ? button : <Tooltip label={NO_VOICE}>{button}</Tooltip>;
}
