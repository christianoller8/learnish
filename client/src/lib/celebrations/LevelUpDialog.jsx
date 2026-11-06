import { useCallback, useEffect, useRef, useState } from 'react';
import { Button } from '../../design/ui/Button.jsx';
import { Dialog } from '../../design/ui/Dialog.jsx';
import { Sticker } from '../../design/ui/Sticker.jsx';
import { formatNumber } from '../utils/format.js';
import { navigate } from '../router/hashLocation.js';
import { confettiPlayer } from './confetti.js';
import styles from './LevelUpDialog.module.css';

const MAX_LEVEL = 20;

/**
 * Level-up dialog (DESIGN.md §6.4): the gold "Nivel N" sticker drops into its slot, the foil sweeps, a big
 * confetti burst fires from the sticker and two more from the card edges. Everything can be skipped with
 * Esc, Intro, click or any key (jumps to the final state; the dialog stays so you can read it).
 * With reduced motion the dialog appears already composed and there is no confetti.
 *
 * @param {{ event: Extract<import('./bus.js').CelebrationEvent, { type: 'level-up' }>, week?: { tasksCompleted: number, studyMinutes: number }, confettiEnabled: boolean, reduced: boolean, onClose: () => void }} props
 */
export function LevelUpDialog({ event, week, confettiEnabled, reduced, onClose }) {
  const [playing, setPlaying] = useState(!reduced);
  const [sheen, setSheen] = useState(false);
  const dialogRef = useRef(null);
  const canvasRef = useRef(null);
  const stickerRef = useRef(null);
  const cardRef = useRef(null);
  const timers = useRef([]);

  const clearTimers = useCallback(() => {
    timers.current.forEach(clearTimeout);
    timers.current = [];
  }, []);

  const skip = useCallback(() => {
    clearTimers();
    setPlaying(false);
    setSheen(false);
  }, [clearTimers]);

  // Choreography timeline (ms): confetti at 740 and 920, foil sweep at 820.
  useEffect(() => {
    if (reduced) return undefined;
    const centre = () => {
      const rect = stickerRef.current?.getBoundingClientRect();
      return rect ? { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 } : { x: window.innerWidth / 2, y: window.innerHeight / 2 };
    };
    const base = { enabled: confettiEnabled, reduced, hidden: document.hidden, canvas: canvasRef.current };
    timers.current.push(
      setTimeout(() => confettiPlayer.burst({ ...base, size: 'L', origin: centre(), spread: 80 }), 740),
      setTimeout(() => setSheen(true), 820),
      setTimeout(() => {
        const rect = cardRef.current?.getBoundingClientRect();
        if (!rect) return;
        confettiPlayer.burst({ ...base, size: 'L', force: true, count: 30, angle: 60, spread: 50, origin: { x: rect.left - 10, y: rect.top + 120 } });
        confettiPlayer.burst({ ...base, size: 'L', force: true, count: 30, angle: 120, spread: 50, origin: { x: rect.right + 10, y: rect.top + 120 } });
      }, 920),
      setTimeout(() => setPlaying(false), 1600),
    );
    const canvas = canvasRef.current;
    return () => {
      clearTimers();
      if (canvas) confettiPlayer.reset(canvas);
    };
  }, [reduced, confettiEnabled, clearTimers]);

  // Any key / click while playing jumps to the final state.
  useEffect(() => {
    if (!playing) return undefined;
    const onKey = (event_) => {
      event_.preventDefault();
      event_.stopPropagation();
      skip();
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [playing, skip]);

  const { level, title, xpTotal, xpForNextLevel, xpIntoLevel } = event;
  const remaining = xpForNextLevel != null && xpIntoLevel != null ? Math.max(0, xpForNextLevel - xpIntoLevel) : null;
  const isMax = level >= MAX_LEVEL;

  return (
    <Dialog open onClose={onClose} labelledBy="levelup-title" describedBy="levelup-text" bare dismissible={!playing} dialogRef={dialogRef}>
      {/* eslint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-static-element-interactions -- clicking skips the animation; keys are handled on window */}
      <div ref={cardRef} className={`${styles.card} ${playing ? styles.playing : styles.done}`} onClick={playing ? skip : undefined}>
        <div className={styles.stage}>
          <div className={styles.slot} aria-hidden="true">
            <span className={styles.slotDisc}>{String(level).padStart(2, '0')}</span>
          </div>
          <div ref={stickerRef} className={styles.sticker}>
            <Sticker variant="gold-level" size="l" big={level} title={title} tilt={-3} sheen={sheen} ariaLabel={`Cromo de nivel ${level}, ${title}`} />
          </div>
        </div>
        <h2 id="levelup-title" className={styles.title}>
          ¡Nivel {level}!
        </h2>
        <p id="levelup-text" className={styles.text}>
          Ya eres «{title}». Llevas {formatNumber(xpTotal)} XP
          {isMax ? ' y has llegado al nivel máximo.' : remaining != null ? ` y el nivel ${level + 1} está a ${formatNumber(remaining)} XP.` : '.'}
          {week ? ` Esta semana: ${week.tasksCompleted} ${week.tasksCompleted === 1 ? 'tarea' : 'tareas'} y ${week.studyMinutes} min.` : ''}
        </p>
        <div className={styles.actions}>
          <Button variant="primary" data-autofocus onClick={onClose}>
            Seguir
          </Button>
          <Button
            variant="ghost"
            onClick={() => {
              onClose();
              navigate('/achievements');
            }}
          >
            Ver mis logros
          </Button>
        </div>
      </div>
      <canvas ref={canvasRef} className={styles.confetti} aria-hidden="true" />
    </Dialog>
  );
}
