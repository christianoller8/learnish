import { useQueryClient } from '@tanstack/react-query';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useReducedMotion } from '../../app/ThemeProvider.jsx';
import { Sticker } from '../../design/ui/Sticker.jsx';
import { Coin } from '../../design/ui/Tags.jsx';
import { toast } from '../toast/store.js';
import { useProfile } from '../query/hooks.js';
import { qk } from '../query/keys.js';
import { useSound } from '../sound/useSound.js';
import { plural } from '../utils/plural.js';
import { formatStickerNumber } from '../utils/format.js';
import { XP_FLIGHT_MS, STICKER_STICK_MS, centerOf, popFlame, pulse, runAnimation, stickerFadeKeyframes, stickerStickKeyframes, xpFadeKeyframes, xpFlightKeyframes } from './animations.js';
import { celebrationBus } from './bus.js';
import { confettiPlayer, pickBiggest } from './confetti.js';
import { LevelUpDialog } from './LevelUpDialog.jsx';
import styles from './CelebrationProvider.module.css';

const CelebrationContext = createContext({ playing: false });

/** `{ playing }`: true while a celebration is on screen (e.g. to avoid stacking other effects). */
export const useCelebrationState = () => useContext(CelebrationContext);

/** Streak protectors one can keep (MEJORAS R11). */
const FREEZE_MAX = 2;
const SIZE_OF = { 'level-up': 'L', badge: 'M', perfect: 'P', goal: 'S' };
const tierName = { bronze: 'Bronce', silver: 'Plata', gold: 'Oro', holo: 'Holo' };
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Plays celebrations one after another (ARCHITECTURE §8.7): `xp` -> `sticker` -> `badge` -> `perfect` ->
 * `challenge` -> `goal` -> `streak` -> `freeze` -> `level-up`. Each one also plays its optional sound (R14,
 * silent unless the profile turned sounds on; the XP flight never makes a sound). Subscribes to the celebration bus; features never render it.
 *
 * - xp: the "+N XP" chip flies to the XP chip in the top bar (`[data-xp-target]`).
 * - sticker: the sticker appears on `[data-sticker-stage]` (or the screen centre), holds and flies to its slot
 *   (`[data-sticker-slot="<number>"]`, set by `<Slot number>`), then settles.
 * - badge / goal / streak: toasts (`aria-live="polite"`); the flame pops on `[data-streak-target]`.
 * - level-up: the level dialog with the big confetti burst inside it.
 * Confetti: a batch plays only its biggest burst; never with reduced motion or `profile.confetti === false`.
 * Must sit inside Api, Query and Theme providers.
 */
export function CelebrationProvider({ children }) {
  const profile = useProfile({ retry: false });
  const queryClient = useQueryClient();
  const reduced = useReducedMotion();
  const confettiEnabled = profile.data?.confetti !== false;
  const { play: playSound } = useSound();
  const settings = useRef({ confettiEnabled, reduced, playSound });
  useEffect(() => {
    settings.current = { confettiEnabled, reduced, playSound };
  });
  const sound = useCallback((name) => settings.current.playSound(name), []);

  const [overlays, setOverlays] = useState([]);
  const [levelUp, setLevelUp] = useState(null);
  const [announcement, setAnnouncement] = useState('');
  const levelResolver = useRef(null);
  const queue = useRef([]);
  const running = useRef(false);
  const [active, setActive] = useState(false);

  const addOverlay = useCallback((overlay) => {
    const id = `${Date.now()}-${Math.random()}`;
    setOverlays((list) => [...list, { ...overlay, id }]);
    return id;
  }, []);
  const removeOverlay = useCallback((id) => setOverlays((list) => list.filter((o) => o.id !== id)), []);
  const overlayEl = useCallback((id) => document.querySelector(`[data-overlay="${id}"]`), []);

  const burst = useCallback((size, origin, extra) => {
    const { confettiEnabled: enabled, reduced: isReduced } = settings.current;
    confettiPlayer.burst({ size, origin, enabled, reduced: isReduced, hidden: document.hidden, ...extra });
  }, []);

  const playXp = useCallback(
    async (event) => {
      const target = document.querySelector('[data-xp-target]');
      if (!target) return;
      const { reduced: isReduced } = settings.current;
      const to = centerOf(target);
      const from = centerOf(event.origin) ?? { x: window.innerWidth / 2, y: window.innerHeight - 140 };
      const id = addOverlay({ kind: 'xp', amount: event.amount });
      await wait(16);
      const chip = overlayEl(id);
      if (chip) {
        const half = { x: chip.offsetWidth / 2, y: chip.offsetHeight / 2 };
        if (isReduced) {
          chip.style.transform = `translate(${to.x - half.x}px, ${to.y + 36 - half.y}px)`;
          await runAnimation(chip, xpFadeKeyframes(), { duration: 900 });
        } else {
          const a = { x: from.x - half.x, y: from.y - half.y };
          const b = { x: to.x - half.x, y: to.y - half.y };
          chip.style.transform = `translate(${a.x}px, ${a.y}px)`;
          await runAnimation(chip, xpFlightKeyframes(a, b), { duration: XP_FLIGHT_MS, easing: 'cubic-bezier(.45, 0, .2, 1)', fill: 'forwards' });
          pulse(target);
        }
      }
      removeOverlay(id);
    },
    [addOverlay, overlayEl, removeOverlay],
  );

  const playSticker = useCallback(
    async (event) => {
      const { sticker } = event;
      const { reduced: isReduced } = settings.current;
      setAnnouncement(`Cromo ${formatStickerNumber(sticker.number)} pegado en la página de ${sticker.pageTitleEs}.`);
      const slotEl = document.querySelector(`[data-sticker-slot="${sticker.number}"]`);
      const stageEl = document.querySelector('[data-sticker-stage]');
      const slot = centerOf(slotEl);
      if (!slot) {
        toast({ kind: 'success', title: `Cromo ${formatStickerNumber(sticker.number)} pegado`, body: `En la página de ${sticker.pageTitleEs}.` });
        sound('sticker');
        return;
      }
      const stage = centerOf(stageEl) ?? { x: window.innerWidth / 2, y: window.innerHeight / 2 };
      const tilt = ((((sticker.number * 37) % 5) + 5) % 5) - 2;
      const id = addOverlay({ kind: 'sticker', sticker });
      await wait(16);
      const el = overlayEl(id);
      if (el) {
        if (isReduced) await runAnimation(el, stickerFadeKeyframes(slot, tilt), { duration: 200, fill: 'forwards' });
        else await runAnimation(el, stickerStickKeyframes(stage, slot, tilt), { duration: STICKER_STICK_MS, fill: 'forwards' });
        sound('sticker'); // on the slap, when the sticker lands
        slotEl.animate?.([{ opacity: 0.6 }, { opacity: 1 }], { duration: 160 });
      }
      removeOverlay(id);
    },
    [addOverlay, overlayEl, removeOverlay, sound],
  );

  const playLevelUp = useCallback(
    (event) =>
      new Promise((resolve) => {
        levelResolver.current = resolve;
        setLevelUp(event);
        sound('levelUp');
      }),
    [sound],
  );
  const closeLevelUp = useCallback(() => {
    setLevelUp(null);
    levelResolver.current?.();
    levelResolver.current = null;
  }, []);

  /** Plays one batch in the fixed order. Only the biggest confetti of the batch is drawn. */
  const playBatch = useCallback(
    async (batch) => {
      const biggest = pickBiggest(batch.map((e) => SIZE_OF[e.type]).filter(Boolean));
      let confettiSpent = false;
      const takeConfetti = (size) => {
        if (confettiSpent || size !== biggest) return false;
        confettiSpent = true;
        return true;
      };
      for (const event of batch) {
        try {
          switch (event.type) {
            case 'xp':
              await playXp(event);
              break;
            case 'sticker':
              await playSticker(event);
              break;
            case 'badge': {
              const { badge } = event;
              toast({
                kind: 'badge',
                title: 'Insignia desbloqueada',
                body: `${badge.name}: ${badge.descriptionEs}. ${tierName[badge.tier] ?? ''}, +${badge.xp} XP.`,
                foil: badge.tier,
                icon: badge.icon,
                key: `badge-${badge.id}`,
              });
              sound('badge');
              if (takeConfetti('M')) burst('M', { x: window.innerWidth - 180, y: window.innerHeight - 90 });
              await wait(settings.current.reduced ? 120 : 450);
              break;
            }
            case 'perfect':
              if (takeConfetti('P')) burst('P', { x: window.innerWidth / 2, y: window.innerHeight * 0.45 });
              break;
            case 'challenge':
              toast({
                kind: 'challenge',
                title: 'Reto semanal superado',
                body: `${event.challenge.titleEs}. +${event.challenge.xp} XP.`,
                key: `challenge-${event.challenge.weekStart}-${event.challenge.slot}`,
              });
              sound('challenge');
              await wait(settings.current.reduced ? 100 : 300);
              break;
            case 'goal':
              toast({ kind: 'goal', title: 'Objetivo de hoy cumplido', body: `Has llegado a ${event.goal.todayXp} de ${event.goal.goalXp} XP.`, key: 'goal' });
              sound('goal');
              if (takeConfetti('S')) burst('S', { x: window.innerWidth / 2, y: window.innerHeight * 0.4 });
              await wait(settings.current.reduced ? 100 : 300);
              break;
            case 'streak': {
              const days = event.streak.current;
              toast({ kind: 'streak', title: `Racha de ${plural(days, 'día', 'días')}`, body: `Vuelve mañana para llegar a ${days + 1}.`, key: 'streak' });
              sound('streak');
              if (!settings.current.reduced) popFlame(document.querySelector('[data-streak-target] svg'));
              await wait(settings.current.reduced ? 100 : 350);
              break;
            }
            case 'freeze': {
              toast({ kind: 'freeze', title: 'Has ganado un protector de racha', body: `Tienes ${event.freezes} de ${FREEZE_MAX}.`, key: 'freeze' });
              sound('freeze');
              await wait(settings.current.reduced ? 100 : 300);
              break;
            }
            case 'level-up': {
              takeConfetti('L');
              const week = queryClient.getQueryData(qk.gamification)?.week;
              await playLevelUp({ ...event, week });
              break;
            }
            default:
              break;
          }
        } catch {
          /* a failed effect must never stall the queue */
        }
      }
    },
    [burst, playLevelUp, playSticker, playXp, queryClient, sound],
  );

  const drain = useCallback(async () => {
    if (running.current) return;
    running.current = true;
    setActive(true);
    while (queue.current.length > 0) {
      await playBatch(queue.current.shift());
    }
    running.current = false;
    setActive(false);
  }, [playBatch]);

  useEffect(
    () =>
      celebrationBus.subscribe((batch) => {
        queue.current.push(batch);
        drain();
      }),
    [drain],
  );

  const value = useMemo(() => ({ playing: active }), [active]);

  return (
    <CelebrationContext.Provider value={value}>
      {children}
      <div className="sr-only" role="status" aria-live="polite">
        {announcement}
      </div>
      {createPortal(
        overlays.map((o) =>
          o.kind === 'xp' ? (
            <div key={o.id} data-overlay={o.id} className={styles.xpFly} aria-hidden="true">
              <Coin size={20} />+{o.amount} XP
            </div>
          ) : (
            <div key={o.id} data-overlay={o.id} className={styles.stickerFly} aria-hidden="true">
              <Sticker
                variant="component"
                component={o.sticker.component}
                size="m"
                number={o.sticker.number}
                score={o.sticker.score ?? undefined}
                maxScore={o.sticker.maxScore ?? undefined}
                meta={o.sticker.pageTitleEs}
                tilt={false}
                ariaLabel={`Cromo ${o.sticker.number}`}
              />
            </div>
          ),
        ),
        document.body,
      )}
      {levelUp ? (
        <LevelUpDialog
          event={levelUp}
          week={levelUp.week}
          confettiEnabled={confettiEnabled}
          reduced={reduced}
          onClose={closeLevelUp}
        />
      ) : null}
    </CelebrationContext.Provider>
  );
}
