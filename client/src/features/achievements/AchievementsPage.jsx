import { Tabs, tabId, tabPanelId } from '../../design/ui/Tabs.jsx';
import { useGamification } from '../../lib/query/hooks.js';
import { useQueryParams } from '../../lib/router/useQueryParams.js';
import { AlbumTab } from './AlbumTab.jsx';
import { BadgesTab } from './BadgesTab.jsx';
import { ChallengesTab } from './ChallengesTab.jsx';
import { LevelHeader } from './LevelHeader.jsx';
import { LevelsTab } from './LevelsTab.jsx';
import styles from './AchievementsPage.module.css';

const BASE = 'achievements';
const TABS = [
  { value: 'album', label: 'Álbum' },
  { value: 'badges', label: 'Insignias' },
  { value: 'challenges', label: 'Retos' },
  { value: 'levels', label: 'Niveles' },
];

/** `/achievements`: level header, then the sticker album, the badges, the weekly challenges and the level ladder. */
export default function AchievementsPage() {
  const [params, setParams] = useQueryParams();
  const requested = params.get('tab');
  const tab = TABS.some((t) => t.value === requested) ? requested : 'album';
  const gamification = useGamification();
  const badges = gamification.data?.badges;
  const badgeSummary = badges ? { total: badges.length, obtained: badges.filter((b) => b.unlockedAt != null).length } : undefined;

  return (
    <div className={styles.page}>
      <LevelHeader />
      <Tabs label="Logros" value={tab} onChange={(value) => setParams({ tab: value === 'album' ? null : value })} items={TABS} idBase={BASE} className={styles.tabs} />
      <div role="tabpanel" id={tabPanelId(BASE, tab)} aria-labelledby={tabId(BASE, tab)} className={styles.panel} key={tab}>
        {tab === 'album' ? <AlbumTab badgeSummary={badgeSummary} /> : tab === 'badges' ? <BadgesTab /> : tab === 'challenges' ? <ChallengesTab /> : <LevelsTab />}
      </div>
    </div>
  );
}
