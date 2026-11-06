import { Link } from 'wouter';
import { Icon } from '../design/icons/Icon.jsx';
import { Menu } from '../design/ui/Menu.jsx';
import { AnimatedNumber, Progress } from '../design/ui/Progress.jsx';
import { Coin, Disc, Flame, Kbd } from '../design/ui/Tags.jsx';
import { useGamification, useProfile } from '../lib/query/hooks.js';
import { formatNumber } from '../lib/utils/format.js';
import { TOUR_TARGETS, tourAttr } from '../lib/tour/targets.js';
import { plural } from '../lib/utils/plural.js';
import { Mark } from './Brand.jsx';
import { usePalette } from './palette.js';
import { useTheme } from './ThemeProvider.jsx';
import styles from './TopBar.module.css';

/**
 * Streak chip: flame + days, plus the protector balance (shield + number) when there is one (R11).
 * Outlined when there is no streak or it is at risk (no XP yet after 20:00).
 */
export function StreakChip({ streak, atRisk }) {
  const current = streak?.current ?? 0;
  const freezes = streak?.freezes?.available ?? 0;
  const lit = current > 0 && !atRisk;
  const base = `Racha de ${plural(current, 'día', 'días')}`;
  const protectors = freezes > 0 ? `, ${plural(freezes, 'protector', 'protectores')}` : '';
  return (
    <Link
      href="/progress"
      className={styles.streak}
      data-streak-target
      aria-label={atRisk ? `${base}${protectors}. Estudia hoy para no perderla.` : `${base}${protectors}`}
    >
      <Flame lit={lit} />
      <span className="t-num">{current}</span>
      <small className={styles.streakUnit}>{current === 1 ? 'día' : 'días'}</small>
      {freezes > 0 ? (
        <span className={styles.shield} aria-hidden="true">
          <Icon name="shield-check" size={16} />
          <span className="t-num">{freezes}</span>
        </span>
      ) : null}
    </Link>
  );
}

/** XP chip: coin, total XP, 56 px mini bar to the next level and the level disc. Flight target for "+N XP". */
export function XpChip({ xp, level }) {
  const total = xp?.total ?? 0;
  return (
    <Link
      href="/achievements"
      className={styles.xp}
      data-xp-target
      aria-label={level ? `${formatNumber(total)} XP, nivel ${level.level}, ${level.title}` : `${formatNumber(total)} XP`}
    >
      <Coin />
      <span className={styles.xpValue}>
        <AnimatedNumber value={total} />
        <small>XP</small>
      </span>
      <Progress value={level?.progress ?? 0} label="Progreso hacia el siguiente nivel" variant="xp" height={6} className={styles.mini} />
      <Disc title={level?.title}>{level?.level ?? '–'}</Disc>
    </Link>
  );
}

function Avatar({ name }) {
  const { theme, setTheme } = useTheme();
  const initial = name?.trim()?.[0]?.toUpperCase();
  const { openShortcuts } = usePalette();
  return (
    <Menu
      label="Cuenta"
      items={[
        { label: 'Perfil y ajustes', icon: 'sliders', href: '/settings' },
        { kind: 'separator' },
        { label: 'Tema según el sistema', icon: 'monitor', checked: theme === 'system', onSelect: () => setTheme('system') },
        { label: 'Tema claro', icon: 'sun', checked: theme === 'light', onSelect: () => setTheme('light') },
        { label: 'Tema oscuro', icon: 'moon', checked: theme === 'dark', onSelect: () => setTheme('dark') },
        { kind: 'separator' },
        { label: 'Atajos de teclado', icon: 'keyboard', onSelect: () => openShortcuts?.() },
      ]}
      trigger={
        <button type="button" className={styles.avatar} aria-label="Cuenta y ajustes">
          {initial ?? <Icon name="user" size={20} />}
        </button>
      }
    />
  );
}

/**
 * Top bar (64 px, sticky): search trigger on the left (opens the command palette), streak, XP and avatar on
 * the right. On mobile (56 px): mark, page title, search icon, streak and XP without the mini bar.
 * @param {{ title?: string }} props
 */
export function TopBar({ title }) {
  const { openPalette } = usePalette();
  const gamification = useGamification({ retry: false });
  const profile = useProfile({ retry: false });
  const g = gamification.data;
  const hour = new Date().getHours();
  const atRisk = Boolean(g) && !g.streak.studiedToday && g.streak.current > 0 && hour >= 20;

  return (
    <header className={styles.topbar}>
      <Mark className={styles.mobileMark} />
      {title ? <span className={`t-h4 ${styles.mobileTitle}`}>{title}</span> : null}
      <button type="button" className={styles.search} onClick={openPalette} {...tourAttr(TOUR_TARGETS.search)} aria-keyshortcuts="Control+K" aria-label="Buscar en Learnish">
        <Icon name="search" size={20} />
        <span className={styles.searchText}>Buscar en Learnish</span>
        <Kbd className={styles.searchKbd}>Ctrl K</Kbd>
      </button>
      <div className={styles.right}>
        <div className={styles.chips} {...tourAttr(TOUR_TARGETS.streak)}>
          <StreakChip streak={g?.streak} atRisk={atRisk} />
          <XpChip xp={g?.xp} level={g?.level} />
        </div>
        <Avatar name={profile.data?.name} />
      </div>
    </header>
  );
}
