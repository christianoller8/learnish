import { describe, expect, it } from 'vitest';
import { LEVEL_TITLES, MAX_LEVEL, levelInfo, levelTable, xpToReach } from '../../src/domain/levels.js';

const TABLE = [0, 200, 500, 900, 1400, 2000, 2700, 3500, 4400, 5400, 6500, 7700, 9000, 10400, 11900, 13500, 15200, 17000, 18900, 20900];

describe('levels', () => {
  it('matches the whole table of ARCHITECTURE §6.5', () => {
    TABLE.forEach((xp, i) => expect(xpToReach(i + 1), `level ${i + 1}`).toBe(xp));
    expect(MAX_LEVEL).toBe(20);
    expect(LEVEL_TITLES).toHaveLength(20);
    expect(LEVEL_TITLES[0]).toBe('Primeras páginas');
    expect(LEVEL_TITLES[19]).toBe('Campeón del B2 First');
    expect(LEVEL_TITLES[10]).toBe('Estratega del Use of English');
  });

  it('exposes the table for the API', () => {
    const rows = levelTable();
    expect(rows).toHaveLength(20);
    expect(rows[1]).toEqual({ level: 2, title: 'Lector atento', xpToReach: 200 });
  });

  it('is level 1 with no XP', () => {
    expect(levelInfo(0)).toEqual({ level: 1, title: 'Primeras páginas', xpIntoLevel: 0, xpForNextLevel: 200, progress: 0, isMax: false });
  });

  it('changes level exactly at the thresholds', () => {
    expect(levelInfo(199).level).toBe(1);
    expect(levelInfo(200)).toMatchObject({ level: 2, xpIntoLevel: 0, xpForNextLevel: 300 });
    expect(levelInfo(499).level).toBe(2);
    expect(levelInfo(500).level).toBe(3);
    expect(levelInfo(5399).level).toBe(9);
    expect(levelInfo(5400).level).toBe(10);
  });

  it('reports the progress inside a level', () => {
    expect(levelInfo(350)).toMatchObject({ level: 2, xpIntoLevel: 150, xpForNextLevel: 300, progress: 0.5 });
  });

  it('stays at level 20 with a full bar when XP keeps growing', () => {
    expect(levelInfo(20900)).toEqual({ level: 20, title: 'Campeón del B2 First', xpIntoLevel: 0, xpForNextLevel: null, progress: 1, isMax: true });
    expect(levelInfo(99999)).toMatchObject({ level: 20, xpForNextLevel: null, progress: 1, isMax: true });
  });

  it('treats negative or invalid XP as 0', () => {
    expect(levelInfo(-5).level).toBe(1);
    expect(levelInfo(Number.NaN).level).toBe(1);
  });
});
