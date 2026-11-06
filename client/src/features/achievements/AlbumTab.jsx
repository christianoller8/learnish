import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { Link } from 'wouter';
import { Icon } from '../../design/icons/Icon.jsx';
import { Button } from '../../design/ui/Button.jsx';
import { ComponentChip } from '../../design/ui/Tags.jsx';
import { Banner, EmptyState, Skeleton } from '../../design/ui/Feedback.jsx';
import { AnimatedNumber, Progress } from '../../design/ui/Progress.jsx';
import { Slot, Sticker } from '../../design/ui/Sticker.jsx';
import { useApi } from '../../lib/api/ApiProvider.jsx';
import { errorMessage } from '../../lib/api/errors.js';
import { qk } from '../../lib/query/keys.js';
import { useQueryParams } from '../../lib/router/useQueryParams.js';
import { cx } from '../../lib/utils/cx.js';
import { dayKey, formatShortDate } from '../../lib/utils/dates.js';
import { useSkeletonGate } from '../../lib/utils/useSkeletonGate.js';
import { cleanTitle, defaultPageId, groupAlbumPages, isObtained, newNumbers, pageStats, stickerProps, taskRoute } from './albumUtils.js';
import { useAlbum } from './queries.js';
import styles from './AlbumTab.module.css';

/**
 * The album once its data is here. `fresh` freezes which stickers were new when the page opened: we tell the
 * server we saw them right away (clearing the badge for everyone else), but keep the "Nuevo" pills and the
 * foil sweep on screen for this visit.
 */
function AlbumBody({ album, badgeSummary }) {
  const api = useApi();
  const queryClient = useQueryClient();
  const [params, setParams] = useQueryParams();
  const [fresh] = useState(() => newNumbers(album));
  const marked = useRef(false);

  useEffect(() => {
    if (marked.current) return;
    marked.current = true;
    api
      .markAlbumSeen()
      .then(({ albumSeenAt }) => {
        queryClient.setQueryData(qk.album, (old) =>
          old
            ? {
                ...old,
                albumSeenAt,
                pages: old.pages.map((p) => ({ ...p, stickers: p.stickers.map((s) => ({ ...s, isNew: false })) })),
                recent: old.recent.map((r) => ({ ...r, isNew: false })),
              }
            : old,
        );
      })
      .catch(() => {
        marked.current = false; // try again the next time the album opens
      });
  }, [api, queryClient]);

  const requested = params.get('page');
  const pageId = album.pages.some((p) => p.id === requested) ? requested : defaultPageId(album);
  const page = album.pages.find((p) => p.id === pageId);
  const stats = pageStats(page);
  const firstSlot = page?.stickers.find((s) => !isObtained(s));

  return (
    <div className={styles.album}>
      <div className={styles.summary}>
        <p className={styles.total}>
          <b className="t-num-xl">
            <AnimatedNumber value={album.obtained} from={0} />
          </b>
          <span>de {album.total} cromos</span>
        </p>
        <Progress id="album-all" value={album.total ? album.obtained / album.total : 0} label="Cromos conseguidos" valueText={`${album.obtained} de ${album.total}`} className={styles.totalBar} />
      </div>

      <div className={styles.layout}>
        <nav className={styles.index} aria-label="Páginas del álbum">
          <ul>
            {groupAlbumPages(album.pages).map((group) => (
              <li key={group.label ?? 'extras'} className={styles.group}>
                {group.label ? <p className={styles.groupLabel}>{group.label}</p> : null}
                <ul>
                  {group.items.map(({ page: p, label }) => {
                    const s = pageStats(p);
                    return (
                      <li key={p.id}>
                        <button
                          type="button"
                          className={cx(styles.indexItem, p.id === pageId && styles.current)}
                          aria-current={p.id === pageId ? 'page' : undefined}
                          aria-label={`${cleanTitle(p.titleEs)}, ${s.obtained} de ${s.total}`}
                          onClick={() => setParams({ page: p.id })}
                        >
                          <span className={styles.indexTitle}>{label}</span>
                          <span className={styles.indexCount}>
                            {s.complete ? <Icon name="check" size={16} className={styles.done} /> : null}
                            <span className="num" aria-hidden="true">
                              {s.obtained} de {s.total}
                            </span>
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </li>
            ))}
            <li>
              <Link href="/achievements?tab=badges" className={styles.indexItem}>
                <span className={styles.indexTitle}>Insignias</span>
                <span className={styles.indexCount}>
                  <span className="num">
                    {badgeSummary.obtained} de {badgeSummary.total}
                  </span>
                </span>
              </Link>
            </li>
          </ul>
        </nav>

        {page ? (
          <section className={styles.page} aria-labelledby="album-page-title" key={page.id}>
            <header className={styles.pageHead}>
              <h2 className="t-h3" id="album-page-title">
                {cleanTitle(page.titleEs)}
                {stats.complete ? (
                  <span className={styles.complete} title="Página completa">
                    <Icon name="check-circle" size={22} />
                    <span className="sr-only">Página completa</span>
                  </span>
                ) : null}
              </h2>
              <div className={styles.pageMeta}>
                {page.component ? <ComponentChip component={page.component} /> : null}
                <span className={cx(styles.count, 'num')}>
                  {stats.obtained} de {stats.total}
                </span>
              </div>
            </header>

            {stats.obtained === 0 && firstSlot ? (
              <div className={styles.emptyNote}>
                <div>
                  <p className="t-h4">Ningún cromo en esta página</p>
                  <p>Termina una tarea de esta parte y su cromo se pegará aquí.</p>
                </div>
                <Button variant="primary" href={taskRoute(page.id, firstSlot.taskId, '/achievements')} icon="play">
                  Empezar {firstSlot.title}
                </Button>
              </div>
            ) : null}

            <ul className={styles.grid}>
              {page.stickers.map((s, i) => (
                <li key={s.number} className={styles.cell} style={{ '--i': Math.min(i, 8) }}>
                  {isObtained(s) ? (
                    <Sticker
                      size="m"
                      {...stickerProps(s, page)}
                      isNew={fresh.has(s.number)}
                      sheen={fresh.has(s.number)}
                      dataLine={`Conseguido el ${formatShortDate(dayKey(new Date(s.obtainedAt)))}`}
                      href={taskRoute(page.id, s.taskId, '/achievements')}
                    />
                  ) : (
                    <Slot size="m" number={s.number} href={taskRoute(page.id, s.taskId, '/achievements')} ariaLabel={`Cromo ${s.number}, por conseguir: ${s.title}`} />
                  )}
                </li>
              ))}
            </ul>
          </section>
        ) : (
          <EmptyState icon="album" title="El álbum está vacío" text="El contenido todavía no se ha cargado." />
        )}
      </div>
    </div>
  );
}

/** Album tab: loading, error and the album itself. */
export function AlbumTab({ badgeSummary }) {
  const query = useAlbum();
  const showSkeleton = useSkeletonGate(query.isPending);
  if (query.isError) {
    return (
      <Banner
        kind="error"
        title="No he podido cargar el álbum"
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
      <div className={styles.loading} aria-hidden="true">
        {Array.from({ length: 6 }, (_, i) => (
          <Skeleton key={i} shape="sticker" />
        ))}
      </div>
    ) : null;
  }
  return <AlbumBody album={query.data} badgeSummary={badgeSummary ?? query.data.badgePage} />;
}
