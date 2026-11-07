import { Banner, Skeleton } from '../../design/ui/Feedback.jsx';
import { Button } from '../../design/ui/Button.jsx';
import { useProfile } from '../../lib/query/hooks.js';
import { errorMessage } from '../../lib/api/errors.js';
import { useSkeletonGate } from '../../lib/utils/useSkeletonGate.js';
import { AboutSection, AiSection, AppearanceSection, ListeningSection, ProfileSection, ShortcutsSection, SpeechSection, TourSection } from './SettingsSections.jsx';
import { ReminderSection } from './ReminderSection.jsx';
import styles from './SettingsPage.module.css';

/** `/settings`: profile, appearance, listening voice, AI key, shortcuts and about. Each change saves at once. */
export default function SettingsPage() {
  const profile = useProfile();
  const showSkeleton = useSkeletonGate(profile.isPending);

  return (
    <div className={styles.page}>
      <h1 className="t-h2">Ajustes</h1>
      <p className={`t-lead ${styles.intro}`}>Tu perfil, el aspecto de la app y el feedback con IA. Todo se guarda al momento.</p>

      {profile.isError ? (
        <Banner
          kind="error"
          title="No he podido cargar tus ajustes"
          action={
            <Button size="sm" variant="secondary" onClick={() => profile.refetch()}>
              Reintentar
            </Button>
          }
        >
          {errorMessage(profile.error)}
        </Banner>
      ) : profile.data ? (
        <>
          <ProfileSection profile={profile.data} />
          <AppearanceSection profile={profile.data} />
          <ReminderSection profile={profile.data} />
          <ListeningSection />
          <AiSection profile={profile.data} />
          <SpeechSection profile={profile.data} />
          <TourSection />
          <ShortcutsSection />
          <AboutSection />
        </>
      ) : showSkeleton ? (
        <div className={styles.skeletons} aria-hidden="true">
          <Skeleton height={26} width="30%" />
          <Skeleton height={44} />
          <Skeleton height={44} />
          <Skeleton height={26} width="30%" />
          <Skeleton height={44} />
        </div>
      ) : null}
    </div>
  );
}
