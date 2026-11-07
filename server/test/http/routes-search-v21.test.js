import { describe, expect, it } from 'vitest';
import { makeApp } from './helpers.js';

describe('R20 search route', () => {
  it('GET /api/search reports the corrected query', async () => {
    const { get } = await makeApp();
    const response = await get('/api/search?q=condicinales');
    expect(response.statusCode).toBe(200);
    expect(response.json()).toMatchObject({ query: 'condicinales', correctedQuery: 'condicionales' });
    expect((await get('/api/search?q=conditionals')).json().correctedQuery).toBeNull();
  });
});
