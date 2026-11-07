import { describe, expect, it } from 'vitest';
import { LAST_REMINDED_KEY, permissionLabel, reminderDue, reminderMessage, remainingXp } from './reminder.js';

const at = (iso) => new Date(iso);
const base = { today: '2026-11-06', reminderTime: '19:00', enabled: true, goalMet: false, lastRemindedDay: null };

describe('reminderDue', () => {
  it('is false before the reminder time', () => {
    expect(reminderDue({ ...base, now: at('2026-11-06T18:59:00') })).toBe(false);
    expect(reminderDue({ ...base, now: at('2026-11-06T08:00:00') })).toBe(false);
  });

  it('is true from the reminder time on', () => {
    expect(reminderDue({ ...base, now: at('2026-11-06T19:00:00') })).toBe(true);
    expect(reminderDue({ ...base, now: at('2026-11-06T23:59:00') })).toBe(true);
  });

  it('is false when the reminder is off', () => {
    expect(reminderDue({ ...base, enabled: false, now: at('2026-11-06T20:00:00') })).toBe(false);
  });

  it('is false when the goal is already met', () => {
    expect(reminderDue({ ...base, goalMet: true, now: at('2026-11-06T20:00:00') })).toBe(false);
  });

  it('is false when today was already reminded, true again the next day', () => {
    expect(reminderDue({ ...base, lastRemindedDay: '2026-11-06', now: at('2026-11-06T20:00:00') })).toBe(false);
    expect(reminderDue({ ...base, lastRemindedDay: '2026-11-05', now: at('2026-11-06T20:00:00') })).toBe(true);
  });

  it('follows a changed reminder time', () => {
    expect(reminderDue({ ...base, reminderTime: '07:30', now: at('2026-11-06T07:29:00') })).toBe(false);
    expect(reminderDue({ ...base, reminderTime: '07:30', now: at('2026-11-06T07:30:00') })).toBe(true);
  });

  it('is false for an invalid time instead of firing at once', () => {
    expect(reminderDue({ ...base, reminderTime: '25:99', now: at('2026-11-06T20:00:00') })).toBe(false);
    expect(reminderDue({ ...base, reminderTime: '', now: at('2026-11-06T20:00:00') })).toBe(false);
    expect(reminderDue({ ...base, reminderTime: undefined, now: at('2026-11-06T20:00:00') })).toBe(false);
  });

  it('compares against the given today, so a day change resets it', () => {
    // 00:30 of the next day with the old "today" key would still be "after 19:00" of the old day: callers pass the new key.
    expect(reminderDue({ ...base, today: '2026-11-07', lastRemindedDay: '2026-11-06', now: at('2026-11-07T00:30:00') })).toBe(false);
    expect(reminderDue({ ...base, today: '2026-11-07', lastRemindedDay: '2026-11-06', now: at('2026-11-07T19:05:00') })).toBe(true);
  });
});

describe('remainingXp and reminderMessage', () => {
  it('computes the XP missing for the goal', () => {
    expect(remainingXp({ goalXp: 50, todayXp: 15 })).toBe(35);
    expect(remainingXp({ goalXp: 50, todayXp: 80 })).toBe(0);
    expect(remainingXp(undefined)).toBe(0);
  });

  it('words the message in Spanish', () => {
    expect(reminderMessage(35)).toBe('Te faltan 35 XP para tu objetivo de hoy.');
    expect(reminderMessage(12000)).toBe('Te faltan 12.000 XP para tu objetivo de hoy.');
    expect(reminderMessage(0)).toBe('Todavía no has estudiado hoy.');
  });
});

describe('permissionLabel', () => {
  it.each([
    ['granted', 'Notificaciones permitidas'],
    ['denied', 'Bloqueadas: actívalas en el candado de la barra de direcciones. Mientras tanto te aviso dentro de la app.'],
    ['unsupported', 'Este navegador no admite notificaciones'],
    ['default', 'Al activarlo, el navegador te pedirá permiso para las notificaciones.'],
  ])('%s', (state, text) => {
    expect(permissionLabel(state)).toBe(text);
  });
});

it('exports the storage key of the last reminded day', () => {
  expect(LAST_REMINDED_KEY).toBe('learnish.reminder.lastDay');
});
