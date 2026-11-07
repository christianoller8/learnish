import { describe, expect, it } from 'vitest';
import { makeApp } from './helpers.js';

describe('R11 weekly summary route', () => {
  it('GET /api/progress/weekly answers the last finished week and validates the week', async () => {
    const { get } = await makeApp();
    const response = await get('/api/progress/weekly');
    expect(response.statusCode).toBe(200);
    expect(response.json()).toMatchObject({ weekStart: '2026-10-26', weekEnd: '2026-11-01', studiedDays: 0 });
    expect((await get('/api/progress/weekly?week=2026-10-26')).statusCode).toBe(200);
    for (const week of ['2026-10-27', '2026-11-02', 'nope', '2026-13-01']) {
      const bad = await get(`/api/progress/weekly?week=${week}`);
      expect([week, bad.statusCode]).toEqual([week, 400]);
      expect(bad.json().error.code).toBe('VALIDATION_ERROR');
    }
  });

  it('PATCH /api/profile stores weeklySeenWeek and refuses a non-Monday or a future week', async () => {
    const { call, get } = await makeApp();
    const ok = await call('PATCH', '/api/profile', { payload: { weeklySeenWeek: '2026-10-26' } });
    expect(ok.statusCode).toBe(200);
    expect((await get('/api/profile')).json().weeklySeenWeek).toBe('2026-10-26');
    expect((await call('PATCH', '/api/profile', { payload: { weeklySeenWeek: '2026-10-27' } })).statusCode).toBe(400);
    expect((await call('PATCH', '/api/profile', { payload: { weeklySeenWeek: '2026-11-09' } })).statusCode).toBe(400);
    expect((await call('PATCH', '/api/profile', { payload: { weeklySeenWeek: null } })).statusCode).toBe(200);
  });
});
