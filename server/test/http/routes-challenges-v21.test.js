import { describe, expect, it } from 'vitest';
import { makeApp } from './helpers.js';

describe('R20 challenge routes', () => {
  it('GET /api/challenges/week creates and returns three challenges', async () => {
    const { get } = await makeApp();
    const response = await get('/api/challenges/week');
    expect(response.statusCode).toBe(200);
    const body = response.json();
    expect(body).toMatchObject({ weekStart: '2026-11-02', weekEnd: '2026-11-08', daysLeft: 3 });
    expect(body.items).toHaveLength(3);
    expect(body.items[0]).toEqual(expect.objectContaining({ titleEs: expect.any(String), target: expect.any(Number), progress: 0, xp: 60, completedAt: null }));
    expect((await get('/api/challenges/week')).json().items.map((i) => i.kind)).toEqual(body.items.map((i) => i.kind));
  });

  it('GET /api/challenges/history validates weeks', async () => {
    const { get } = await makeApp();
    await get('/api/challenges/week');
    expect((await get('/api/challenges/history')).json().items).toEqual([{ weekStart: '2026-11-02', total: 3, completed: 0, xp: 0 }]);
    expect((await get('/api/challenges/history?weeks=26')).statusCode).toBe(200);
    expect((await get('/api/challenges/history?weeks=0')).statusCode).toBe(400);
    expect((await get('/api/challenges/history?weeks=27')).statusCode).toBe(400);
  });
});
