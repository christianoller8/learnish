// Levels (ARCHITECTURE §6.5). xpToReach(L) = 50·L·(L+1) − 100.

export const MAX_LEVEL = 20;

export const LEVEL_TITLES = [
  'Primeras páginas', 'Lector atento', 'Aprendiz de gramática', 'Cazador de palabras', 'Explorador del B1',
  'Constructor de frases', 'Oído fino', 'Voz segura', 'Escritor en ciernes', 'Rumbo al B2',
  'Estratega del Use of English', 'Maestro de las collocations', 'Domador de phrasal verbs', 'Lector crítico', 'Orador convincente',
  'Ensayista', 'Candidato preparado', 'Con un pie en el C1', 'Leyenda del First', 'Campeón del B2 First',
];

/** Accumulated XP needed to reach level L. */
export function xpToReach(level) {
  return 50 * level * (level + 1) - 100;
}

/** Rows for the API: every level with its title and threshold. */
export function levelTable() {
  return LEVEL_TITLES.map((title, i) => ({ level: i + 1, title, xpToReach: xpToReach(i + 1) }));
}

/**
 * @param {number} xpTotal
 * @returns {{ level: number, title: string, xpIntoLevel: number, xpForNextLevel: number|null, progress: number, isMax: boolean }}
 */
export function levelInfo(xpTotal) {
  const xp = Number.isFinite(xpTotal) && xpTotal > 0 ? xpTotal : 0;
  let level = 1;
  while (level < MAX_LEVEL && xp >= xpToReach(level + 1)) level += 1;
  const title = LEVEL_TITLES[level - 1];
  if (level === MAX_LEVEL) {
    return { level, title, xpIntoLevel: xp - xpToReach(level), xpForNextLevel: null, progress: 1, isMax: true };
  }
  const xpIntoLevel = xp - xpToReach(level);
  const xpForNextLevel = xpToReach(level + 1) - xpToReach(level);
  return { level, title, xpIntoLevel, xpForNextLevel, progress: xpIntoLevel / xpForNextLevel, isMax: false };
}
