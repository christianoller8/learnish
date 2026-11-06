import { useEffect, useRef, useState } from 'react';
import { Button } from './Button.jsx';
import { cx } from '../../lib/utils/cx.js';
import { isReducedMotion } from '../../lib/theme/preferences.js';
import styles from './Dialog.module.css';

const CLOSE_MS = 150;

/**
 * Native `<dialog>` modal (top layer). Esc closes (`onClose`), the backdrop click closes unless
 * `dismissible={false}`, focus returns to the trigger on close. Enter: scale .96 -> 1 with opacity
 * (220 ms); exit 150 ms. Reduced motion: opacity only. Put `autoFocus` on the safe action.
 *
 * `canvasHostRef` receives the `<dialog>` element so the celebration layer can draw confetti on a
 * canvas inside it (the top layer hides any page canvas).
 *
 * @param {{ open: boolean, onClose: () => void, labelledBy: string, describedBy?: string,
 *   size?: 'sm'|'md'|'lg', dismissible?: boolean, bare?: boolean, className?: string,
 *   dialogRef?: import('react').MutableRefObject<HTMLDialogElement|null>, children: import('react').ReactNode }} props
 *   `bare` renders no card chrome (the child draws its own card, e.g. the level-up dialog).
 */
export function Dialog({ open, onClose, labelledBy, describedBy, size = 'md', dismissible = true, bare = false, className, dialogRef, children }) {
  const innerRef = useRef(null);
  const ref = dialogRef ?? innerRef;
  const [mounted, setMounted] = useState(open);
  const [closing, setClosing] = useState(false);
  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  });

  useEffect(() => {
    const dlg = ref.current;
    if (open) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- mount the content before showing the modal
      setMounted(true);
      setClosing(false);
      return undefined;
    }
    if (!dlg || !dlg.open) {
      setMounted(false);
      return undefined;
    }
    setClosing(true);
    const timer = setTimeout(
      () => {
        dlg.close();
        setClosing(false);
        setMounted(false);
      },
      isReducedMotion() ? 80 : CLOSE_MS,
    );
    return () => clearTimeout(timer);
  }, [open, ref]);

  useEffect(() => {
    const dlg = ref.current;
    if (open && mounted && dlg && !dlg.open) {
      dlg.showModal();
      // Focus the safe action (marked data-autofocus) instead of the first control.
      dlg.querySelector('[data-autofocus]')?.focus();
    }
  }, [open, mounted, ref]);

  useEffect(() => {
    const dlg = ref.current;
    if (!dlg) return undefined;
    const handleClose = () => {
      if (open) onCloseRef.current?.();
    };
    const handleCancel = (event) => {
      if (!dismissible) event.preventDefault();
    };
    const handleBackdrop = (event) => {
      if (dismissible && event.target === dlg) onCloseRef.current?.();
    };
    dlg.addEventListener('close', handleClose);
    dlg.addEventListener('cancel', handleCancel);
    dlg.addEventListener('mousedown', handleBackdrop);
    return () => {
      dlg.removeEventListener('close', handleClose);
      dlg.removeEventListener('cancel', handleCancel);
      dlg.removeEventListener('mousedown', handleBackdrop);
    };
  }, [open, dismissible, ref, mounted]);

  if (!mounted && !open) return null;
  return (
    <dialog
      ref={ref}
      className={cx(styles.dialog, closing && styles.closing)}
      aria-labelledby={labelledBy}
      aria-describedby={describedBy}
    >
      {bare ? (
        children
      ) : (
        <div className={cx(styles.card, styles[size], className)}>{children}</div>
      )}
    </dialog>
  );
}

/**
 * Confirmation dialog (DESIGN.md §9.4): title, text, Cancel (safe, focused) + action.
 * @param {{ open: boolean, title: string, text?: import('react').ReactNode, confirmLabel: string, cancelLabel?: string,
 *   danger?: boolean, loading?: boolean, onConfirm: () => void, onCancel: () => void }} props
 */
export function ConfirmDialog({ open, title, text, confirmLabel, cancelLabel = 'Cancelar', danger = false, loading = false, onConfirm, onCancel }) {
  return (
    <Dialog open={open} onClose={onCancel} labelledBy="confirm-title" describedBy={text ? 'confirm-text' : undefined} size="sm">
      <h2 id="confirm-title" className="t-h3">
        {title}
      </h2>
      {text ? (
        <p id="confirm-text" className={cx('t-body', styles.text)}>
          {text}
        </p>
      ) : null}
      <div className={styles.actions}>
        <Button variant="secondary" onClick={onCancel} data-autofocus>
          {cancelLabel}
        </Button>
        <Button variant={danger ? 'danger' : 'primary'} onClick={onConfirm} loading={loading}>
          {confirmLabel}
        </Button>
      </div>
    </Dialog>
  );
}
