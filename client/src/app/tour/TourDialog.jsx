import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Button } from '../../design/ui/Button.jsx';
import { placeCard, spotlightPolygon } from '../../lib/tour/placement.js';
import { resolveTourSteps, stepPosition } from '../../lib/tour/resolve.js';
import { TOUR_STEPS } from '../../lib/tour/steps.js';
import { useMediaQuery } from '../../lib/utils/useMediaQuery.js';
import styles from './TourDialog.module.css';

const PADDING = 6;
const CARD_WIDTH = 340;
const LATE_TARGETS_MS = [350, 900];

// The focus fallback after closing outlives the dialog on purpose (the toast that opened the tour leaves later), so
// it is tracked here and cancelled when another tour mounts: it must never pull focus away from it.
let focusFallbackTimer = 0;

const isVisible = (element) => {
  const rect = element.getBoundingClientRect();
  return rect.width > 0 && rect.height > 0;
};

const toBox = (rect) => ({ left: rect.left, top: rect.top, width: rect.width, height: rect.height, right: rect.right, bottom: rect.bottom });

/**
 * The guided tour (MEJORAS R20): a modal `<dialog>` (focus trapped, background inert, focus returned when it
 * closes) with a dark scrim that leaves the target visible through a `clip-path` hole, a ring around it and a
 * card with the step text. Moving between steps animates the hole, the ring and the card over 220 ms (none with
 * reduced motion). Esc skips. Steps whose target is missing are skipped; Home steps that load late are picked up
 * after a moment. Until that lookup settles the sequence can still grow, so an early "Siguiente" is queued and
 * applied once it has: nobody skips a step that is about to appear.
 *
 * @param {{ onClose: (completed: boolean) => void, isElementVisible?: (element: Element) => boolean }} props
 *   `completed` is true for "Terminar" and for skipping (both save `tourDone`). `isElementVisible` is injectable
 *   because jsdom has no layout.
 */
export function TourDialog({ onClose, isElementVisible = isVisible }) {
  const dialogRef = useRef(null);
  const cardRef = useRef(null);
  const nextRef = useRef(null);
  const titleId = useId();
  const textId = useId();
  const desktop = useMediaQuery('(min-width: 768px)');
  const [currentId, setCurrentId] = useState(null);
  const [tick, setTick] = useState(0);
  const [advanceQueued, setAdvanceQueued] = useState(false);
  const [box, setBox] = useState(null);
  const [viewport, setViewport] = useState(() => ({ width: window.innerWidth, height: window.innerHeight }));
  const [cardHeight, setCardHeight] = useState(190);

  // What the late lookup needs to apply a queued "Siguiente" against the settled sequence.
  const latest = useRef({ currentId, desktop, isElementVisible });
  useEffect(() => {
    latest.current = { currentId, desktop, isElementVisible };
  });
  const queuedRef = useRef(false);

  // Targets that render after the route settled (Home content) are looked up again shortly after opening. The last
  // lookup also applies a queued "Siguiente": it lands on the first step after the current one in the settled sequence.
  useEffect(() => {
    const timers = LATE_TARGETS_MS.map((ms, i) => setTimeout(() => {
      setTick((t) => t + 1);
      if (i !== LATE_TARGETS_MS.length - 1 || !queuedRef.current) return;
      queuedRef.current = false;
      setAdvanceQueued(false);
      const { currentId: from, desktop: isDesktop, isElementVisible: visibleFn } = latest.current;
      const fresh = resolveTourSteps(TOUR_STEPS, document, { mobile: !isDesktop, isVisible: visibleFn });
      const next = fresh[stepPosition(fresh, from).index + 1];
      if (next) setCurrentId(next.id);
    }, ms));
    return () => timers.forEach(clearTimeout);
  }, []);

  // `tick` and `currentId` are not read inside: they re-run the DOM lookup on purpose.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const steps = useMemo(() => resolveTourSteps(TOUR_STEPS, document, { mobile: !desktop, isVisible: isElementVisible }), [desktop, tick, currentId, isElementVisible]);
  const position = stepPosition(steps, currentId);
  const step = steps[position.index];
  const element = step?.element;
  const settled = tick >= LATE_TARGETS_MS.length;


  useLayoutEffect(() => {
    const dialog = dialogRef.current;
    const opener = document.activeElement;
    clearTimeout(focusFallbackTimer);
    dialog.showModal();
    // The browser focuses the first control ("Saltar visita"); the safe, forward action gets it instead.
    nextRef.current?.focus();
    return () => {
      if (dialog.open) dialog.close();
      // `close()` returns focus to the opener; when that is gone (the toast's "Ver" button), land on <main>.
      const toMain = () => {
        const gone = !opener?.isConnected || opener === document.body;
        const active = document.activeElement;
        const lost = !active || active === document.body || dialog.contains(active);
        if (gone && lost) document.getElementById('main-content')?.focus();
      };
      toMain();
      focusFallbackTimer = setTimeout(toMain, 400); // the toast leaves after its exit animation, possibly after the tour closed
    };
  }, []);

  useLayoutEffect(() => {
    const measure = () => {
      setViewport({ width: window.innerWidth, height: window.innerHeight });
      setBox(element?.isConnected ? toBox(element.getBoundingClientRect()) : null);
      if (cardRef.current) setCardHeight(cardRef.current.offsetHeight);
    };
    element?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
    measure();
    let frame = 0;
    const schedule = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(measure);
    };
    window.addEventListener('resize', schedule);
    window.addEventListener('scroll', schedule, true);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('resize', schedule);
      window.removeEventListener('scroll', schedule, true);
    };
  }, [element, step?.id]);

  // No step to show (nothing on screen): close instead of leaving an empty modal.
  useEffect(() => {
    if (steps.length === 0 && tick > 0) onClose(false);
  }, [steps.length, tick, onClose]);

  const go = (delta) => {
    if (delta > 0 && !settled && !position.isLast) {
      queuedRef.current = true;
      setAdvanceQueued(true);
      return;
    }
    const next = steps[position.index + delta];
    if (next) setCurrentId(next.id);
  };
  const finishedRef = useRef(false);
  const finish = () => {
    if (finishedRef.current) return; // Esc fires both `cancel` and `keydown`: save `tourDone` once
    finishedRef.current = true;
    onClose(true);
  };

  const cardWidth = Math.min(CARD_WIDTH, viewport.width - 32);
  const place = placeCard(box, { width: cardWidth, height: cardHeight }, viewport);

  return (
    <dialog
      ref={dialogRef}
      className={styles.root}
      aria-labelledby={titleId}
      aria-describedby={textId}
      onCancel={(event) => {
        event.preventDefault();
        finish();
      }}
      onKeyDown={(event) => {
        if (event.key === 'Escape') {
          event.preventDefault();
          finish();
        }
      }}
    >
      <div className={styles.scrim} style={{ clipPath: spotlightPolygon(box, PADDING) }} aria-hidden="true" />
      {box ? (
        <div
          className={styles.ring}
          aria-hidden="true"
          style={{
            width: box.width + PADDING * 2,
            height: box.height + PADDING * 2,
            transform: `translate(${box.left - PADDING}px, ${box.top - PADDING}px)`,
          }}
        />
      ) : null}
      <div
        ref={cardRef}
        className={styles.card}
        data-side={place.side}
        style={{ width: cardWidth, transform: `translate(${place.x}px, ${place.y}px)` }}
      >
        <div className={styles.inner}>
          {/* The counter sits outside the live region: a late lookup that only changes the total must not re-read the step. */}
          <p className={`t-small ${styles.counter}`}>
            {position.number} de {position.total}
          </p>
          {/* The title and text are announced politely when the step changes. */}
          <div className={styles.step} aria-live="polite" aria-atomic="true">
            <h2 id={titleId} className="t-h3">
              {step?.title ?? 'Visita guiada'}
            </h2>
            <p id={textId} className={styles.text}>
              {step?.text}
            </p>
          </div>
          <div className={styles.actions}>
            <Button variant="ghost" size="sm" onClick={finish}>
              Saltar visita
            </Button>
            <span className={styles.spacer} />
            <Button variant="secondary" size="sm" onClick={() => go(-1)} disabled={position.isFirst || advanceQueued}>
              Anterior
            </Button>
            <Button ref={nextRef} variant="primary" size="sm" data-autofocus onClick={position.isLast ? finish : () => go(1)} aria-busy={advanceQueued || undefined} className={advanceQueued ? styles.pending : undefined}>
              {position.isLast ? 'Terminar' : 'Siguiente'}
            </Button>
          </div>
        </div>
      </div>
    </dialog>
  );
}
