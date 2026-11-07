import { useEffect, useState, useSyncExternalStore } from 'react';
import { Icon } from '../icons/Icon.jsx';
import { Button } from './Button.jsx';
import { toastStore } from '../../lib/toast/store.js';
import { cx } from '../../lib/utils/cx.js';
import styles from './Toast.module.css';

const KIND_ICON = {
  success: 'check',
  error: 'alert',
  info: 'info',
  badge: 'album',
  streak: 'flame',
  goal: 'target',
  challenge: 'trophy',
  freeze: 'shield-check',
};

function ToastItem({ toast: item }) {
  const [entering, setEntering] = useState(true);
  useEffect(() => {
    const frame = requestAnimationFrame(() => setEntering(false));
    return () => cancelAnimationFrame(frame);
  }, []);
  const pause = () => toastStore.pause(item.id);
  const resume = () => toastStore.resume(item.id);
  return (
    <div
      className={cx(styles.toast, styles[item.kind])}
      data-entering={entering || undefined}
      data-leaving={item.leaving || undefined}
      onMouseEnter={pause}
      onMouseLeave={resume}
      onFocus={pause}
      onBlur={resume}
    >
      <span className={styles.icon} style={item.foil ? { background: `var(--foil-${item.foil})`, color: '#15172e' } : undefined} aria-hidden="true">
        {item.leading ?? <Icon name={item.icon ?? KIND_ICON[item.kind] ?? 'info'} size={20} className={item.kind === 'streak' ? styles.flame : undefined} />}
      </span>
      <span className={styles.text}>
        <b>{item.title}</b>
        {item.body ? <span>{item.body}</span> : null}
      </span>
      {item.action ? (
        <Button
          size="sm"
          variant="secondary"
          onClick={() => {
            item.action.onClick();
            toastStore.dismiss(item.id);
          }}
        >
          {item.action.label}
        </Button>
      ) : null}
      {item.secondaryAction ? (
        <Button
          size="sm"
          variant="ghost"
          onClick={() => {
            item.secondaryAction.onClick();
            toastStore.dismiss(item.id);
          }}
        >
          {item.secondaryAction.label}
        </Button>
      ) : null}
      <Button size="sm" variant="ghost" icon="x" label="Cerrar aviso" className={styles.close} onClick={() => toastStore.dismiss(item.id)} />
    </div>
  );
}

/**
 * Toast region: bottom-right (bottom-centre on mobile, above the tab bar), `aria-live="polite"`.
 * Mount once (AppShell does). Show toasts with `toast()` from lib/toast/store.js.
 */
export function ToastRegion() {
  const toasts = useSyncExternalStore(toastStore.subscribe, toastStore.getSnapshot, toastStore.getSnapshot);
  return (
    <div className={styles.region} role="region" aria-label="Avisos" aria-live="polite" aria-relevant="additions">
      {toasts.map((item) => (
        <ToastItem key={item.id} toast={item} />
      ))}
    </div>
  );
}
