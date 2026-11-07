import { describe, expect, it } from 'vitest';
import { explainErrorInfo } from './explainErrors.js';

describe('explainErrorInfo', () => {
  it('says what is missing and sends the user to Settings', () => {
    expect(explainErrorInfo('AI_KEY_MISSING')).toMatchObject({ message: 'Para pedir explicaciones con IA, añade tu clave en Ajustes.', settings: true, retry: false });
    expect(explainErrorInfo('AI_CONSENT_REQUIRED')).toMatchObject({ settings: true, retry: false });
    expect(explainErrorInfo('AI_CONSENT_REQUIRED').message).toMatch(/Anthropic/);
  });

  it('names the daily limit of explanations', () => {
    expect(explainErrorInfo('AI_DAILY_LIMIT')).toMatchObject({ message: 'Has llegado al límite de 30 explicaciones al día.', retry: false, settings: false });
  });

  it('knows a correct answer needs no explanation', () => {
    expect(explainErrorInfo('NOT_WRONG')).toMatchObject({ message: 'Esta respuesta ya es correcta.', retry: false });
  });

  it('adds the wait when the server says when to retry', () => {
    expect(explainErrorInfo('AI_RATE_LIMITED', { retryAfterSeconds: 90 }).message).toMatch(/2 minutos/);
  });

  it('falls back to the shared AI messages and to the server text', () => {
    expect(explainErrorInfo('AI_REFUSED').retry).toBe(false);
    expect(explainErrorInfo('SOMETHING', undefined, 'Texto del servidor').message).toBe('Texto del servidor');
  });
});
