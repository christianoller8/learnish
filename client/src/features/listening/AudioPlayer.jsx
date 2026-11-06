import { useCallback, useEffect, useEffectEvent, useReducer, useRef, useState } from 'react';
import { Banner, Button, Icon, Progress, SegmentedControl } from '../../design/index.js';
import { isTypingTarget } from '../practice/player/useQuestionKeys.js';
import { cx } from '../../lib/utils/cx.js';
import { RATES } from '../../lib/speech/prefs.js';
import { buildQueue, createSpeechPlayer } from '../../lib/speech/tts.js';
import { useVoices } from '../../lib/speech/useVoices.js';
import styles from './AudioPlayer.module.css';

/**
 * Player state seen by the screen: the last speech event, the queue index of the last fragment that sounded and
 * where "Reproducir" continues after a stop (null = from the start). A repeated sentence ends without finishing the audio.
 */
function playerReducer(current, next) {
  if (next.status === 'playing') return { speech: next, spoken: next.index, resumeAt: next.index, total: next.total };
  if (next.status === 'ended') return { ...current, speech: next, resumeAt: next.index === next.total - 1 ? null : next.index };
  return { ...current, speech: next };
}

/** The player the user touched last: `R` and `Shift+R` act on it (starting a player already stops the previous one). */
let keyboardOwner = null;

/**
 * Voice availability notices shared by every listening screen: unsupported browser, no English voice
 * (how to install one) and a hint when the voice is not British.
 * @param {{ voices: ReturnType<typeof useVoices>, quiet?: boolean }} props
 */
export function VoiceNotice({ voices, quiet = false }) {
  if (!voices.ready) return <p className={styles.loading}>Cargando voces…</p>;
  if (!voices.supported) {
    return (
      <Banner kind="warning" title="Tu navegador no puede leer en voz alta">
        Abre LEARNISH con Edge o Chrome para escuchar los audios. Mientras tanto puedes leer la transcripción cuando respondas.
      </Banner>
    );
  }
  if (voices.picked.quality === 'none') {
    return (
      <Banner kind="warning" title="No encuentro ninguna voz inglesa">
        En Windows: Configuración, Hora e idioma, Voz, Agregar voces (inglés, Reino Unido). Después recarga la página.
      </Banner>
    );
  }
  if (voices.picked.quality === 'en' && !quiet) {
    return <p className={styles.hint}>Con una voz británica sonará más parecido al examen. Puedes elegirla en Ajustes.</p>;
  }
  return null;
}

/** Five bars that move while audio plays (transform only; still under reduced motion). */
function Bars({ active }) {
  return (
    <span className={cx(styles.bars, active && styles.barsOn)} aria-hidden="true">
      {[0, 1, 2, 3, 4].map((i) => (
        <i key={i} style={{ '--i': i }} />
      ))}
    </span>
  );
}

/**
 * Practice audio player (DESIGN.md §7.4): play/stop, from the start, repeat the last sentence, speed 0.85× / 1×,
 * sentence progress and current speaker. The script is read with the Web Speech API; with no voice it explains what to do.
 * `onActive` reports the fragment that sounds (`{ turnIndex, chunkIndex }`) so a transcript can highlight it; it keeps
 * pointing at the last fragment while stopped and clears when the whole audio has ended.
 *
 * Keys (when this was the last player used, outside text fields): `R` starts over, `Shift+R` repeats the last sentence.
 *
 * @param {{ turns: { speaker: string, voice?: 'female'|'male', text: string }[], label?: string, compact?: boolean, voices?: ReturnType<typeof useVoices>, className?: string, onActive?: (position: { turnIndex: number, chunkIndex: number } | null) => void }} props
 */
export function AudioPlayer({ turns, label = 'Audio', compact = false, voices: voicesProp, className, onActive }) {
  const own = useVoices();
  const voices = voicesProp ?? own;
  const [rate, setRate] = useState(voices.rate);
  const [{ speech: state, spoken, resumeAt, total }, dispatch] = useReducer(playerReducer, { speech: { status: 'idle' }, spoken: null, resumeAt: null, total: 0 });
  const [player] = useState(() => createSpeechPlayer({ onState: dispatch }));

  // Tell the transcript which fragment sounds; the whole audio ending clears it, a stop or a repeat leaves it where it is.
  const notify = useEffectEvent((position) => onActive?.(position));
  useEffect(() => {
    if (state.status === 'playing') notify({ turnIndex: state.turnIndex, chunkIndex: state.chunkIndex });
    else if (state.status === 'ended' && resumeAt == null) notify(null);
  }, [state, resumeAt]);
  const handle = useRef({});
  useEffect(() => {
    const mine = handle.current;
    return () => {
      player.stop();
      if (keyboardOwner === mine) keyboardOwner = null;
    };
  }, [player]);

  const start = useCallback(
    (range, nextRate = rate) => {
      keyboardOwner = handle.current;
      player.play(buildQueue(turns, voices.picked, { rate: nextRate }), range);
    },
    [player, turns, voices.picked, rate],
  );
  const restart = useCallback(() => start({ from: 0 }), [start]);
  const repeatSentence = useCallback(() => {
    if (spoken != null) start({ from: spoken, to: spoken });
  }, [start, spoken]);

  // R / Shift+R follow the player used last. Instant: no animation is tied to a key.
  const latest = useRef({ restart, repeatSentence, status: state.status });
  useEffect(() => {
    latest.current = { restart, repeatSentence, status: state.status };
  });
  useEffect(() => {
    const onKeyDown = (event) => {
      if (keyboardOwner !== handle.current || event.ctrlKey || event.metaKey || event.altKey) return;
      if (isTypingTarget(event.target) || document.querySelector('dialog[open]')) return;
      if (event.key === 'R' && event.shiftKey) {
        event.preventDefault();
        latest.current.repeatSentence();
      } else if (event.key === 'r' && !event.shiftKey && latest.current.status !== 'idle') {
        event.preventDefault();
        latest.current.restart();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const playing = state.status === 'playing';
  const disabled = !voices.supported || (voices.ready && voices.picked.quality === 'none');
  const progress = playing && state.total ? (state.index + 1) / state.total : state.status === 'ended' && resumeAt == null ? 1 : 0;
  const stoppedMidway = !playing && resumeAt != null && spoken != null;

  return (
    <div className={cx(styles.player, compact && styles.compact, className)} role="group" aria-label={label}>
      {!compact && <VoiceNotice voices={voices} />}
      <div className={styles.row}>
        <Button
          variant="primary"
          size={compact ? 'md' : 'lg'}
          icon={playing ? 'stop' : 'play'}
          label={playing ? 'Parar el audio' : state.status === 'ended' && resumeAt == null ? 'Escuchar otra vez' : 'Reproducir el audio'}
          disabled={disabled}
          onClick={() => (playing ? player.stop() : start({ from: resumeAt ?? 0 }))}
          className={styles.play}
        />
        <Button variant="secondary" size={compact ? 'sm' : 'md'} icon="repeat" disabled={disabled || (state.status === 'idle' && spoken == null)} onClick={restart} aria-keyshortcuts="R">
          {compact ? 'Repetir' : 'Desde el principio'}
        </Button>
        <Button
          variant="secondary"
          size={compact ? 'sm' : 'md'}
          icon="replay"
          label={compact ? 'Repetir frase' : undefined}
          disabled={disabled || spoken == null}
          onClick={repeatSentence}
          aria-keyshortcuts="Shift+R"
        >
          {compact ? undefined : 'Repetir frase'}
        </Button>
        {!compact && (
          <SegmentedControl
            label="Velocidad"
            size="sm"
            value={String(rate)}
            onChange={(value) => {
              const next = Number(value);
              setRate(next);
              if (playing) start({ from: 0 }, next);
            }}
            options={RATES.map((r) => ({ value: String(r), label: `${String(r).replace('.', ',')}×` }))}
          />
        )}
        <Bars active={playing} />
      </div>
      <div className={styles.status}>
        <Progress value={progress} label="Progreso del audio" height={6} className={styles.bar} />
        <span className={styles.caption} aria-live="polite">
          {playing ? (
            <>
              <Icon name="volume" size={16} /> Frase {state.index + 1} de {state.total}
              {state.speaker ? <> · Hablando: <span lang="en">{state.speaker}</span></> : null}
            </>
          ) : stoppedMidway ? (
            `Parado en la frase ${spoken + 1} de ${total}`
          ) : state.status === 'ended' ? (
            'Audio terminado'
          ) : state.status === 'error' ? (
            'No se ha podido reproducir el audio'
          ) : (
            'Listo para escuchar'
          )}
        </span>
      </div>
    </div>
  );
}
