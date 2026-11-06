import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Banner, Button, Icon, Progress, SegmentedControl } from '../../design/index.js';
import { cx } from '../../lib/utils/cx.js';
import { RATES } from '../../lib/speech/prefs.js';
import { buildQueue, createSpeechPlayer } from '../../lib/speech/tts.js';
import { useVoices } from '../../lib/speech/useVoices.js';
import styles from './AudioPlayer.module.css';

/** Only one audio plays at a time: starting a player stops the previous one. */
let stopCurrent = null;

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
 * Practice audio player (DESIGN.md §7.4): play/stop, from the start, speed 0.85× / 1×, sentence progress
 * and current speaker. The script is read with the Web Speech API; with no voice it explains what to do.
 *
 * @param {{ turns: { speaker: string, voice?: 'female'|'male', text: string }[], label?: string, compact?: boolean, voices?: ReturnType<typeof useVoices>, className?: string }} props
 */
export function AudioPlayer({ turns, label = 'Audio', compact = false, voices: voicesProp, className }) {
  const own = useVoices();
  const voices = voicesProp ?? own;
  const [rate, setRate] = useState(voices.rate);
  const [state, setState] = useState({ status: 'idle' });
  const playerRef = useRef(null);

  const player = useMemo(() => createSpeechPlayer({ onState: (next) => setState(next) }), []);
  useEffect(() => {
    playerRef.current = player;
    return () => {
      player.stop();
      if (stopCurrent === player.stop) stopCurrent = null;
    };
  }, [player]);

  const start = useCallback(
    (nextRate = rate) => {
      if (stopCurrent && stopCurrent !== player.stop) stopCurrent();
      stopCurrent = player.stop;
      player.play(buildQueue(turns, voices.picked, { rate: nextRate }));
    },
    [player, turns, voices.picked, rate],
  );

  const playing = state.status === 'playing';
  const disabled = !voices.supported || (voices.ready && voices.picked.quality === 'none');
  const progress = playing && state.total ? (state.index + 1) / state.total : state.status === 'ended' ? 1 : 0;

  return (
    <div className={cx(styles.player, compact && styles.compact, className)} role="group" aria-label={label}>
      {!compact && <VoiceNotice voices={voices} />}
      <div className={styles.row}>
        <Button
          variant="primary"
          size={compact ? 'md' : 'lg'}
          icon={playing ? 'stop' : 'play'}
          label={playing ? 'Parar el audio' : state.status === 'ended' ? 'Escuchar otra vez' : 'Reproducir el audio'}
          disabled={disabled}
          onClick={() => (playing ? player.stop() : start())}
          className={styles.play}
        />
        <Button variant="secondary" size={compact ? 'sm' : 'md'} icon="replay" disabled={disabled || state.status === 'idle'} onClick={() => start()}>
          {compact ? 'Repetir' : 'Desde el principio'}
        </Button>
        {!compact && (
          <SegmentedControl
            label="Velocidad"
            size="sm"
            value={String(rate)}
            onChange={(value) => {
              const next = Number(value);
              setRate(next);
              if (playing) start(next);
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
