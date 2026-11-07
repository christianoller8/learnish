import { formatNumber } from '../utils/format.js';

/** `localStorage` key: the day the reminder was last shown (banner or notification). */
export const LAST_REMINDED_KEY = 'learnish.reminder.lastDay';

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

/**
 * Whether the study reminder is due now (MEJORAS R15): it is on, today's goal is not met, the local time
 * has reached the reminder time and today was not reminded yet. An invalid time never fires.
 * @param {{ now: Date, today: string, reminderTime: string|undefined, enabled: boolean, goalMet: boolean, lastRemindedDay: string|null }} input
 *   `today` is the local day key of `now`
 */
export function reminderDue({ now, today, reminderTime, enabled, goalMet, lastRemindedDay }) {
  if (!enabled || goalMet || lastRemindedDay === today) return false;
  if (typeof reminderTime !== 'string' || !TIME.test(reminderTime)) return false;
  const [hours, minutes] = reminderTime.split(':').map(Number);
  return now.getHours() * 60 + now.getMinutes() >= hours * 60 + minutes;
}

/** XP still missing for the daily goal. @param {{ goalXp: number, todayXp: number }|undefined} dailyGoal */
export function remainingXp(dailyGoal) {
  if (!dailyGoal) return 0;
  return Math.max(0, dailyGoal.goalXp - dailyGoal.todayXp);
}

/** @param {number} remaining XP missing */
export function reminderMessage(remaining) {
  return remaining > 0 ? `Te faltan ${formatNumber(remaining)} XP para tu objetivo de hoy.` : 'Todavía no has estudiado hoy.';
}

/** @typedef {'granted'|'denied'|'default'|'unsupported'} PermissionState */

const LABELS = {
  granted: 'Notificaciones permitidas',
  denied: 'Bloqueadas: actívalas en el candado de la barra de direcciones. Mientras tanto te aviso dentro de la app.',
  unsupported: 'Este navegador no admite notificaciones',
  default: 'Al activarlo, el navegador te pedirá permiso para las notificaciones.',
};

/** Settings text for the notification permission. @param {PermissionState} state */
export const permissionLabel = (state) => LABELS[state] ?? LABELS.default;

export function readLastRemindedDay() {
  try {
    return localStorage.getItem(LAST_REMINDED_KEY);
  } catch {
    return null;
  }
}

/** @param {string} day */
export function writeLastRemindedDay(day) {
  try {
    localStorage.setItem(LAST_REMINDED_KEY, day);
  } catch {
    /* storage blocked: at worst the reminder shows again after a reload */
  }
}
