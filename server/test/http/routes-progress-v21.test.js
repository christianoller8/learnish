import { describe, expect, it } from 'vitest';
import { makeApp } from './helpers.js';

describe('R9 progress routes', () => {
  it('GET /api/progress/components', async () => {
    const { get } = await makeApp();
    const response = await get('/api/progress/components?days=30');
    expect(response.statusCode).toBe(200);
    const body = response.json();
    expect(body.weeks).toHaveLength(5);
    expect(body.series).toHaveLength(5);
    expect((await get('/api/progress/components')).json().windowDays).toBeNull();
    expect((await get('/api/progress/components?days=0')).statusCode).toBe(400);
    expect((await get('/api/progress/components?days=9999')).statusCode).toBe(400);
    expect((await get('/api/progress/components?foo=1')).statusCode).toBe(400);
  });

  it('GET /api/progress/answers validates component and limit', async () => {
    const { get } = await makeApp();
    expect((await get('/api/progress/answers')).json()).toEqual({ items: [] });
    expect((await get('/api/progress/answers?component=reading&days=30&limit=5')).statusCode).toBe(200);
    expect((await get('/api/progress/answers?component=writing')).statusCode).toBe(400);
    expect((await get('/api/progress/answers?limit=0')).statusCode).toBe(400);
    expect((await get('/api/progress/answers?limit=1001')).statusCode).toBe(400);
  });

  it('GET /api/progress/readiness', async () => {
    const { get } = await makeApp();
    const response = await get('/api/progress/readiness');
    expect(response.statusCode).toBe(200);
    expect(response.json()).toMatchObject({ status: 'insufficient-data', target: 160, estimate: null });
  });
});
