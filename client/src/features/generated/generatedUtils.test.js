import { describe, expect, it } from 'vitest';
import { ApiError } from '../../lib/api/errors.js';
import { DIFFICULTIES, GENERATION_TYPES, bestScoreText, costLine, generationError, normalizeTopic, statusPill, typeInfo, usageLeft } from './generatedUtils.js';

describe('catalogue', () => {
  it('offers the five generable parts in order, each with its component', () => {
    expect(GENERATION_TYPES.map((t) => t.value)).toEqual(['rue.p1', 'rue.p2', 'rue.p3', 'rue.p4', 'rue.p5']);
    expect(GENERATION_TYPES.map((t) => t.component)).toEqual(['use-of-english', 'use-of-english', 'use-of-english', 'use-of-english', 'reading']);
  });
  it('names the three difficulties B1+, B2 and B2+', () => {
    expect(DIFFICULTIES.map((d) => [d.value, d.label])).toEqual([
      [1, 'B1+'],
      [2, 'B2'],
      [3, 'B2+'],
    ]);
  });
  it('finds a type and falls back for an unknown one', () => {
    expect(typeInfo('rue.p2').label).toBe('Parte 2 · Cloze abierto');
    expect(typeInfo('rue.p9')).toMatchObject({ value: 'rue.p9', component: 'reading' });
  });
});

describe('usageLeft and costLine', () => {
  it('counts what is left today', () => {
    expect(usageLeft({ usedToday: 2, dailyLimit: 5 })).toBe(3);
    expect(usageLeft({ usedToday: 7, dailyLimit: 5 })).toBe(0);
    expect(usageLeft(undefined)).toBeNull();
  });
  it('writes the cost line with what is left', () => {
    expect(costLine({ usedToday: 2, dailyLimit: 5 })).toBe('≈ 0,05–0,30 US$ · te quedan 3 hoy');
    expect(costLine({ usedToday: 4, dailyLimit: 5 })).toBe('≈ 0,05–0,30 US$ · te queda 1 hoy');
  });
  it('says when the limit is reached and still shows the cost without data', () => {
    expect(costLine({ usedToday: 5, dailyLimit: 5 })).toBe('Has generado los 5 de hoy. Vuelve mañana.');
    expect(costLine(undefined)).toBe('≈ 0,05–0,30 US$ por ejercicio');
  });
});

describe('normalizeTopic', () => {
  it('trims and drops an empty topic', () => {
    expect(normalizeTopic('  viajes en tren ')).toEqual({ ok: true, value: 'viajes en tren' });
    expect(normalizeTopic('   ')).toEqual({ ok: true, value: undefined });
  });
  it('rejects more than 60 characters', () => {
    expect(normalizeTopic('x'.repeat(61))).toEqual({ ok: false, error: 'El tema admite como máximo 60 caracteres.' });
    expect(normalizeTopic('x'.repeat(60)).ok).toBe(true);
  });
});

describe('statusPill', () => {
  it('flags an unchecked item and a flagged one', () => {
    expect(statusPill('active')).toEqual({ kind: 'new', label: 'Generado por IA · sin revisar' });
    expect(statusPill('flagged')).toEqual({ kind: 'progress', label: 'Marcado' });
  });
});

describe('bestScoreText', () => {
  it('shows the best score or that it was not played', () => {
    expect(bestScoreText({ sessions: 2, completedSessions: 2, bestScore: 6, bestMax: 8, lastAt: 1 })).toBe('Mejor nota: 6 de 8');
    expect(bestScoreText({ sessions: 0, completedSessions: 0, bestScore: null, bestMax: null, lastAt: null })).toBe('Sin jugar');
    expect(bestScoreText({ sessions: 1, completedSessions: 0, bestScore: null, bestMax: null, lastAt: 1 })).toBe('Sin terminar');
  });
});

describe('generationError', () => {
  const err = (code, message, details) => new ApiError(409, code, message, details);
  it('guides to Settings when the key or the consent is missing', () => {
    expect(generationError(err('AI_KEY_MISSING', 'x'))).toMatchObject({ kind: 'settings', text: 'Para generar ejercicios, añade tu clave en Ajustes.' });
    expect(generationError(err('AI_CONSENT_REQUIRED', 'x'))).toMatchObject({ kind: 'settings' });
  });
  it('explains a generation already running and the daily limit', () => {
    expect(generationError(err('AI_IN_PROGRESS', 'x'))).toMatchObject({ kind: 'wait', text: 'Ya hay un ejercicio generándose. Espera unos minutos y vuelve a intentarlo.' });
    expect(generationError(err('AI_DAILY_LIMIT', 'x'))).toMatchObject({ kind: 'limit', text: 'Has llegado al límite de ejercicios generados de hoy.' });
  });
  it('lists the first issues of an invalid draft', () => {
    const e = generationError(err('AI_BAD_RESPONSE', 'x', { issues: ['a', 'b', 'c', 'd', 'e', 'f'] }));
    expect(e).toMatchObject({ kind: 'invalid', text: 'Claude no ha escrito un ejercicio válido. Prueba otra vez.' });
    expect(e.issues).toEqual(['a', 'b', 'c', 'd', 'e']);
  });
  it('falls back to the server message for anything else', () => {
    expect(generationError(new ApiError(502, 'AI_UNAVAILABLE', 'La IA no responde.'))).toMatchObject({ kind: 'other', text: 'La IA no responde.' });
    expect(generationError(new Error('boom'))).toMatchObject({ kind: 'other' });
  });
});
