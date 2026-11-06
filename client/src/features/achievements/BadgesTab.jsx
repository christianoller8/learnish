import { useState } from 'react';
import { Button } from '../../design/ui/Button.jsx';
import { Dialog } from '../../design/ui/Dialog.jsx';
import { Banner, EmptyState, Skeleton } from '../../design/ui/Feedback.jsx';
import { SegmentedControl } from '../../design/ui/Field.jsx';
import { Progress } from '../../design/ui/Progress.jsx';
import { Slot, Sticker } from '../../design/ui/Sticker.jsx';
import { XpTag } from '../../design/ui/Tags.jsx';
import { errorMessage } from '../../lib/api/errors.js';
import { useGamification } from '../../lib/query/hooks.js';
import { dayKey, formatLongDate } from '../../lib/utils/dates.js';
import { useSkeletonGate } from '../../lib/utils/useSkeletonGate.js';
import { badgeEntries, filterBadges } from './albumUtils.js';
import styles from './BadgesTab.module.css';

const FILTERS = [
  { value: 'all', label: 'Todas' },
  { value: 'unlocked', label: 'Conseguidas' },
  { value: 'locked', label: 'Por conseguir' },
];

function BadgeDialog({ badge, onClose }) {
  const progress = badge?.progress;
  return (
    <Dialog open={Boolean(badge)} onClose={onClose} labelledBy="badge-title" describedBy="badge-desc" size="sm">
      {badge ? (
        <div className={styles.dialog}>
          <div className={styles.dialogSticker}>
            {badge.unlocked ? (
              <Sticker variant={badge.tier} size="l" emblem={badge.icon} number={badge.number} title={badge.name} sheen />
            ) : (
              <Slot size="m" number={badge.number} name={badge.name} emblem={badge.icon} ariaLabel={`Insignia ${badge.name}, por conseguir`} />
            )}
          </div>
          <h2 className="t-h3" id="badge-title">
            {badge.name}
          </h2>
          <p id="badge-desc" className={styles.desc}>
            {badge.descriptionEs}
          </p>
          <p className={styles.facts}>
            <span>{badge.tierLabel}</span>
            <XpTag amount={badge.xp} />
          </p>
          {badge.unlocked ? (
            <p className={styles.when}>Desbloqueada el {formatLongDate(dayKey(new Date(badge.unlockedAt)), { year: true })}.</p>
          ) : progress ? (
            <div className={styles.progress}>
              <Progress value={progress.target ? progress.current / progress.target : 0} label={`Progreso de ${badge.name}`} valueText={`${progress.current} de ${progress.target}`} />
              <span>
                {progress.current} de {progress.target}
              </span>
            </div>
          ) : (
            <p className={styles.when}>Se desbloquea cuando se cumpla el criterio.</p>
          )}
          <Button variant="primary" onClick={onClose} data-autofocus>
            Cerrar
          </Button>
        </div>
      ) : null}
    </Dialog>
  );
}

/** Badges tab: the 25 foil stickers (or numbered slots with progress), filterable, with a detail dialog. */
export function BadgesTab() {
  const query = useGamification();
  const showSkeleton = useSkeletonGate(query.isPending);
  const [filter, setFilter] = useState('all');
  const [openId, setOpenId] = useState(null);
  const entries = badgeEntries(query.data?.badges);
  const shown = filterBadges(entries, filter);
  const unlocked = entries.filter((b) => b.unlocked).length;
  const open = entries.find((b) => b.id === openId) ?? null;

  if (query.isError) {
    return (
      <Banner
        kind="error"
        title="No he podido cargar las insignias"
        action={
          <Button size="sm" onClick={() => query.refetch()}>
            Reintentar
          </Button>
        }
      >
        {errorMessage(query.error)}
      </Banner>
    );
  }
  if (!query.data) {
    return showSkeleton ? (
      <div className={styles.grid} aria-hidden="true">
        {Array.from({ length: 8 }, (_, i) => (
          <Skeleton key={i} shape="sticker" />
        ))}
      </div>
    ) : null;
  }

  return (
    <div className={styles.tab}>
      <div className={styles.bar}>
        <p className={styles.count}>
          <b className="t-num-xl">{unlocked}</b>
          <span>de {entries.length} insignias</span>
        </p>
        <SegmentedControl label="Filtrar insignias" value={filter} onChange={setFilter} options={FILTERS} />
      </div>
      {shown.length === 0 ? (
        <EmptyState
          icon="medal"
          title={filter === 'unlocked' ? 'Todavía no tienes insignias' : 'Las tienes todas'}
          text={filter === 'unlocked' ? 'Consigue la primera respondiendo tu primera pregunta.' : 'Cada insignia está desbloqueada. Qué barbaridad.'}
        />
      ) : (
        <ul className={styles.grid} key={filter} aria-label="Insignias">
          {shown.map((b, i) => (
            <li key={b.id} className={styles.cell} style={{ '--i': Math.min(i, 8) }}>
              {b.unlocked ? (
                <Sticker
                  variant={b.tier}
                  size="m"
                  emblem={b.icon}
                  number={b.number}
                  title={b.name}
                  dataLine={b.descriptionEs}
                  ariaLabel={`Insignia ${b.number}, ${b.name}, ${b.tierLabel}, conseguida`}
                  onClick={() => setOpenId(b.id)}
                />
              ) : (
                <Slot
                  size="m"
                  number={b.number}
                  name={b.name}
                  emblem={b.icon}
                  progress={b.progress}
                  criterion={b.progress ? undefined : b.descriptionEs}
                  ariaLabel={`Insignia ${b.number}, ${b.name}, por conseguir: ${b.descriptionEs}`}
                  onClick={() => setOpenId(b.id)}
                />
              )}
            </li>
          ))}
        </ul>
      )}
      <BadgeDialog badge={open} onClose={() => setOpenId(null)} />
    </div>
  );
}
