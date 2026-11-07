/**
 * Thin wrapper around the Notification API (injectable for tests). Every call is guarded: some browsers
 * throw when the constructor is used without a service worker, and permission can change at any time.
 */

/** @typedef {import('./reminder.js').PermissionState} PermissionState */

const defaultCtor = () => (typeof globalThis.Notification === 'function' ? globalThis.Notification : null);

/** @param {any} [Ctor] @returns {PermissionState} */
export function permissionState(Ctor = defaultCtor()) {
  if (!Ctor) return 'unsupported';
  return Ctor.permission === 'granted' || Ctor.permission === 'denied' ? Ctor.permission : 'default';
}

/**
 * Asks for permission. Call it inside the click that enables the reminder (browsers require a gesture).
 * @param {any} [Ctor]
 * @returns {Promise<PermissionState>}
 */
export async function requestNotificationPermission(Ctor = defaultCtor()) {
  if (!Ctor) return 'unsupported';
  try {
    await Ctor.requestPermission();
  } catch {
    /* older browsers use a callback signature; the state below still tells the truth */
  }
  return permissionState(Ctor);
}

/**
 * Shows a system notification when allowed.
 * @param {{ body: string, onClick?: () => void, Ctor?: any }} input
 * @returns {boolean} whether it was shown
 */
export function showNotification({ body, onClick, Ctor = defaultCtor() }) {
  if (permissionState(Ctor) !== 'granted') return false;
  try {
    const notification = new Ctor('Learnish', { body, icon: '/icons/icon-192.png', tag: 'learnish-reminder' });
    notification.onclick = () => {
      onClick?.();
      notification.close?.();
    };
    return true;
  } catch {
    return false;
  }
}
