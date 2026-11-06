import { useSpeech } from '../../lib/speech/index.js';
import { Button } from '../../design/ui/Button.jsx';
import { Tooltip } from '../../design/ui/Tooltip.jsx';

const NO_VOICE = 'No hay ninguna voz inglesa instalada';

/**
 * Speaker button for words and examples (R2). Reads `text` with the voice and speed saved in Settings;
 * pressing it again while it sounds stops it. Disabled, with an explanation, when no English voice exists.
 * `speech` lets a parent share one `useSpeech()` (so a key shortcut and the buttons stop each other).
 * @param {{ text: string, label: string, speech?: ReturnType<typeof useSpeech>, size?: 'sm'|'md', className?: string }} props
 */
export function SpeakButton({ text, label, speech, size = 'sm', className }) {
  const own = useSpeech();
  const { available, speaking, speak, stop } = speech ?? own;
  const onClick = () => {
    if (speaking) stop();
    else speak(text);
  };
  const button = (
    <Button variant="ghost" size={size} icon="volume" disabled={!available} aria-pressed={available ? speaking : undefined} className={className} onClick={onClick}>
      {label}
    </Button>
  );
  return available ? button : <Tooltip label={NO_VOICE}>{button}</Tooltip>;
}
