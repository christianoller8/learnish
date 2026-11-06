import { AudioPlayer } from './AudioPlayer.jsx';

/**
 * Compact audio for a single extract (Listening Part 1 items, error review of a listening question).
 * @param {{ script: { speaker: string, voice?: 'female'|'male', text: string }[], label?: string }} props
 */
export function ExtractAudio({ script, label = 'Extracto' }) {
  return <AudioPlayer turns={script} label={label} compact />;
}
