import { useEffect, useRef, useState } from 'react';
import { cx } from '../../lib/utils/cx.js';
import { isReducedMotion } from '../../lib/theme/preferences.js';
import styles from './Sheet.module.css';

const CLOSE_MS = 200;
const VELOCITY_DISMISS = 0.11; // px/ms: a quick flick closes it regardless of distance (DESIGN.md §7.1)

/**
 * Bottom sheet for mobile (navigator, slot options, filters, the "Más" menu). Native `<dialog>`;
 * slides up in 320 ms (`--ease-drawer`), leaves in 200 ms. Drag the handle (or the sheet) down to close:
 * past a third of its height or faster than 0.11 px/ms; upward drags are damped. Esc and backdrop close.
 * @param {{ open: boolean, onClose: () => void, title: string, children: import('react').ReactNode, className?: string }} props
 */
export function Sheet({ open, onClose, title, children, className }) {
  const dialogRef = useRef(null);
  const sheetRef = useRef(null);
  const drag = useRef(null);
  const [mounted, setMounted] = useState(open);
  const [closing, setClosing] = useState(false);
  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  });

  useEffect(() => {
    const dlg = dialogRef.current;
    if (open) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- mount before showing the modal
      setMounted(true);
      setClosing(false);
      return undefined;
    }
    if (!dlg?.open) {
      setMounted(false);
      return undefined;
    }
    setClosing(true);
    const timer = setTimeout(() => {
      dlg.close();
      setClosing(false);
      setMounted(false);
    }, isReducedMotion() ? 80 : CLOSE_MS);
    return () => clearTimeout(timer);
  }, [open]);

  useEffect(() => {
    const dlg = dialogRef.current;
    if (open && mounted && dlg && !dlg.open) dlg.showModal();
  }, [open, mounted]);

  useEffect(() => {
    const dlg = dialogRef.current;
    if (!dlg) return undefined;
    const onNativeClose = () => open && onCloseRef.current?.();
    const onBackdrop = (event) => event.target === dlg && onCloseRef.current?.();
    dlg.addEventListener('close', onNativeClose);
    dlg.addEventListener('click', onBackdrop);
    return () => {
      dlg.removeEventListener('close', onNativeClose);
      dlg.removeEventListener('click', onBackdrop);
    };
  }, [open, mounted]);

  const onPointerDown = (event) => {
    if (drag.current) return; // ignore extra touches
    drag.current = { id: event.pointerId, startY: event.clientY, startT: performance.now(), dy: 0 };
    event.currentTarget.setPointerCapture(event.pointerId);
  };
  const onPointerMove = (event) => {
    const d = drag.current;
    if (!d || d.id !== event.pointerId) return;
    const raw = event.clientY - d.startY;
    d.dy = raw < 0 ? raw / (1 + Math.abs(raw) / 60) : raw; // friction going up
    sheetRef.current.style.transition = 'none';
    sheetRef.current.style.transform = `translateY(${Math.max(d.dy, -24)}px)`;
  };
  const onPointerUp = (event) => {
    const d = drag.current;
    if (!d || d.id !== event.pointerId) return;
    drag.current = null;
    const sheet = sheetRef.current;
    const velocity = Math.abs(d.dy) / Math.max(1, performance.now() - d.startT);
    sheet.style.transition = '';
    if (d.dy > sheet.offsetHeight / 3 || (d.dy > 0 && velocity > VELOCITY_DISMISS)) {
      sheet.style.transform = '';
      onClose();
    } else {
      sheet.style.transform = '';
    }
  };

  if (!mounted && !open) return null;
  return (
    <dialog ref={dialogRef} className={cx(styles.dialog, closing && styles.closing)} aria-label={title}>
      <div ref={sheetRef} className={cx(styles.sheet, className)}>
        <div
          className={styles.handleZone}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
          aria-hidden="true"
        >
          <span className={styles.handle} />
        </div>
        <h2 className={cx('t-h4', styles.title)}>{title}</h2>
        {children}
      </div>
    </dialog>
  );
}
