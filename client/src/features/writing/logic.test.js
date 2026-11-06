import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '../../lib/api/errors.js';
import { aiErrorInfo } from './aiErrors.js';
import { createDraftSaver } from './draftSaver.js';
import { WRITING_CRITERIA, allScored, bandText, writingTotal } from './rubric.js';
import { wordStatus } from './wordStatus.js';

describe('wordStatus', () => {
  it('says how many words are missing below the range', () => {
    expect(wordStatus(96, [140, 190])).toMatchObject({ state: 'below', message: '96 palabras, faltan 44' });
  });
  it('is fine inside the range, edges included', () => {
    expect(wordStatus(162, [140, 190])).toMatchObject({ state: 'in', message: '162 palabras, dentro del rango' });
    expect(wordStatus(140, [140, 190]).state).toBe('in');
    expect(wordStatus(190, [140, 190]).state).toBe('in');
  });
  it('says how many words are too many above the range', () => {
    expect(wordStatus(204, [140, 190])).toMatchObject({ state: 'above', message: '204 palabras, sobran 14' });
  });
  it('uses singular and a neutral message for an empty text', () => {
    expect(wordStatus(1, [140, 190]).message).toBe('1 palabra, faltan 139');
    expect(wordStatus(0, [140, 190])).toMatchObject({ state: 'empty', message: '0 palabras' });
  });
});

describe('rubric', () => {
  it('has the four official Writing criteria in order', () => {
    expect(WRITING_CRITERIA.map((c) => c.id)).toEqual(['content', 'communicativeAchievement', 'organisation', 'language']);
  });
  it('adds up the four scores (0-20) and knows when all are given', () => {
    expect(writingTotal({ content: 4, communicativeAchievement: 3, organisation: 5, language: 3 })).toBe(15);
    expect(allScored({ content: 4, communicativeAchievement: 3, organisation: 5, language: 3 }, WRITING_CRITERIA)).toBe(true);
    expect(allScored({ content: 4 }, WRITING_CRITERIA)).toBe(false);
    expect(allScored({ content: 0, communicativeAchievement: 0, organisation: 0, language: 0 }, WRITING_CRITERIA)).toBe(true);
  });
  it('gives a descriptor for every band, in between ones marked as such', () => {
    const content = WRITING_CRITERIA[0];
    expect(bandText(content, 5)).toMatch(/Todos los puntos/);
    expect(bandText(content, 3)).toMatch(/Casi todos/);
    expect(bandText(content, 4)).toMatch(/Entre/);
    expect(bandText(content, 0)).toMatch(/No alcanza/);
  });
});

describe('aiErrorInfo', () => {
  it('maps every code of ARCHITECTURE §6.11 to a Spanish message and tells what to do', () => {
    expect(aiErrorInfo('AI_KEY_INVALID').message).toBe('La clave de API no es válida o no tiene permisos.');
    expect(aiErrorInfo('AI_BILLING').message).toBe('Tu cuenta de Anthropic no tiene saldo disponible.');
    expect(aiErrorInfo('AI_UNAVAILABLE').message).toMatch(/saturado|no está disponible/);
    expect(aiErrorInfo('AI_OFFLINE').message).toBe('No hay conexión con Anthropic. Revisa tu Internet.');
    expect(aiErrorInfo('AI_REFUSED').message).toBe('Claude no ha podido corregir este texto.');
    expect(aiErrorInfo('AI_BAD_RESPONSE').message).toBe('La respuesta llegó incompleta; vuelve a intentarlo.');
    expect(aiErrorInfo('AI_DAILY_LIMIT').retry).toBe(false);
  });
  it('sends key problems to Settings and lets transient ones retry', () => {
    expect(aiErrorInfo('AI_KEY_MISSING').settings).toBe(true);
    expect(aiErrorInfo('AI_KEY_INVALID').settings).toBe(true);
    expect(aiErrorInfo('AI_CONSENT_REQUIRED').settings).toBe(true);
    expect(aiErrorInfo('AI_OFFLINE').retry).toBe(true);
    expect(aiErrorInfo('AI_BAD_RESPONSE').retry).toBe(true);
  });
  it('adds the wait for rate limits and falls back for unknown codes', () => {
    expect(aiErrorInfo('AI_RATE_LIMITED', { retryAfterSeconds: 90 }).message).toBe('Demasiadas peticiones; prueba en 2 minutos.');
    expect(aiErrorInfo('AI_RATE_LIMITED').message).toBe('Demasiadas peticiones; prueba en unos minutos.');
    expect(aiErrorInfo('SOMETHING_ELSE', undefined, 'texto del servidor').message).toBe('texto del servidor');
    expect(aiErrorInfo('NETWORK').message).toMatch(/No puedo conectar/);
  });
});

describe('createDraftSaver', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  function make({ save, version = 1, storage } = {}) {
    const statuses = [];
    const saver = createDraftSaver({
      save: save ?? vi.fn(async ({ version: v }) => ({ version: v + 1 })),
      onStatus: (s) => statuses.push(s),
      version,
      storage: storage ?? { set: vi.fn(), clear: vi.fn() },
      now: () => Date.now(),
    });
    return { saver, statuses };
  }

  it('saves 3 seconds after the last keystroke, sending the current version', async () => {
    const save = vi.fn(async ({ version }) => ({ version: version + 1 }));
    const { saver, statuses } = make({ save });
    saver.change('Hello');
    await vi.advanceTimersByTimeAsync(2900);
    saver.change('Hello world');
    await vi.advanceTimersByTimeAsync(2900);
    expect(save).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(200);
    expect(save).toHaveBeenCalledTimes(1);
    expect(save).toHaveBeenCalledWith({ text: 'Hello world', version: 1 });
    expect(statuses.at(-1)).toMatchObject({ kind: 'saved' });
    expect(saver.getVersion()).toBe(2);
  });

  it('flushes at once on blur and resolves when saved', async () => {
    const save = vi.fn(async ({ version }) => ({ version: version + 1 }));
    const { saver } = make({ save });
    saver.change('Draft');
    await saver.flush();
    expect(save).toHaveBeenCalledTimes(1);
    await saver.flush();
    expect(save).toHaveBeenCalledTimes(1);
  });

  it('does not save when nothing changed back to the saved text', async () => {
    const save = vi.fn(async ({ version }) => ({ version: version + 1 }));
    const { saver } = make({ save });
    saver.setSaved('abc');
    saver.change('abcd');
    saver.change('abc');
    await vi.advanceTimersByTimeAsync(5000);
    expect(save).not.toHaveBeenCalled();
  });

  it('saves again if the text changed while a save was in flight', async () => {
    let resolveFirst;
    const save = vi
      .fn()
      .mockImplementationOnce(() => new Promise((resolve) => (resolveFirst = resolve)))
      .mockImplementation(async ({ version }) => ({ version: version + 1 }));
    const { saver } = make({ save });
    saver.change('one');
    const first = saver.flush();
    saver.change('one two');
    resolveFirst({ version: 2 });
    await first;
    await vi.advanceTimersByTimeAsync(3100);
    expect(save).toHaveBeenCalledTimes(2);
    expect(save).toHaveBeenLastCalledWith({ text: 'one two', version: 2 });
  });

  it('flush keeps going until the newest text is saved, so a submit during an autosave sends the latest text', async () => {
    let resolveFirst;
    const save = vi
      .fn()
      .mockImplementationOnce(() => new Promise((resolve) => (resolveFirst = resolve)))
      .mockImplementation(async ({ version }) => ({ version: version + 1 }));
    const { saver } = make({ save });
    saver.change('one');
    saver.flush();
    saver.change('one two');
    const submitFlush = saver.flush();
    resolveFirst({ version: 2 });
    await submitFlush;
    expect(save).toHaveBeenCalledTimes(2);
    expect(save).toHaveBeenLastCalledWith({ text: 'one two', version: 2 });
    expect(saver.getVersion()).toBe(3);
    await saver.flush();
    expect(save).toHaveBeenCalledTimes(2);
  });

  it('flush stops looping when a save fails, leaving the retry to the timer', async () => {
    const save = vi.fn().mockResolvedValueOnce({ version: 2 }).mockRejectedValue(new ApiError(0, 'NETWORK', 'down'));
    const { saver } = make({ save });
    saver.change('one');
    const done = saver.flush();
    saver.change('one two');
    await done;
    expect(save).toHaveBeenCalledTimes(2);
  });

  it('keeps a local copy and retries when the server is unreachable', async () => {
    const storage = { set: vi.fn(), clear: vi.fn() };
    const save = vi
      .fn()
      .mockRejectedValueOnce(new ApiError(0, 'NETWORK', 'sin red'))
      .mockImplementation(async ({ version }) => ({ version: version + 1 }));
    const { saver, statuses } = make({ save, storage });
    saver.change('Important essay');
    await saver.flush();
    expect(statuses.at(-1)).toMatchObject({ kind: 'offline' });
    expect(storage.set).toHaveBeenCalledWith('Important essay');
    await vi.advanceTimersByTimeAsync(5100);
    expect(save).toHaveBeenCalledTimes(2);
    expect(statuses.at(-1)).toMatchObject({ kind: 'saved' });
    expect(storage.clear).toHaveBeenCalled();
  });

  it('stops autosaving on a stale version until the user decides', async () => {
    const save = vi.fn().mockRejectedValue(new ApiError(409, 'STALE_DRAFT', 'otra pestaña'));
    const { saver, statuses } = make({ save });
    saver.change('Mine');
    await saver.flush();
    expect(statuses.at(-1)).toMatchObject({ kind: 'stale' });
    saver.change('Mine again');
    await vi.advanceTimersByTimeAsync(10_000);
    expect(save).toHaveBeenCalledTimes(1);
    // The user keeps their text: adopt the server version and save again.
    save.mockResolvedValue({ version: 8 });
    saver.resolveStale({ version: 7 });
    await saver.flush();
    expect(save).toHaveBeenLastCalledWith({ text: 'Mine again', version: 7 });
    expect(saver.getVersion()).toBe(8);
  });

  it('reports other errors without losing the text and retries later', async () => {
    const save = vi.fn().mockRejectedValueOnce(new ApiError(500, 'INTERNAL', 'fallo')).mockResolvedValue({ version: 2 });
    const { saver, statuses } = make({ save });
    saver.change('Text');
    await saver.flush();
    expect(statuses.at(-1)).toMatchObject({ kind: 'error' });
    await vi.advanceTimersByTimeAsync(10_100);
    expect(statuses.at(-1)).toMatchObject({ kind: 'saved' });
  });

  it('dispose cancels pending timers', async () => {
    const save = vi.fn(async ({ version }) => ({ version: version + 1 }));
    const { saver } = make({ save });
    saver.change('x');
    saver.dispose();
    await vi.advanceTimersByTimeAsync(10_000);
    expect(save).not.toHaveBeenCalled();
  });
});
