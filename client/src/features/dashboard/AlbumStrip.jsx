import { Link } from 'wouter';
import { Button } from '../../design/ui/Button.jsx';
import { SectionHead } from '../../design/ui/Card.jsx';
import { Banner, Skeleton } from '../../design/ui/Feedback.jsx';
import { AnimatedNumber, Progress } from '../../design/ui/Progress.jsx';
import { Slot, Sticker } from '../../design/ui/Sticker.jsx';
import { errorMessage } from '../../lib/api/errors.js';
import { useSkeletonGate } from '../../lib/utils/useSkeletonGate.js';
import { stickerProps, stripFor } from '../achievements/albumUtils.js';
import styles from './AlbumStrip.module.css';

/** Small stickers have no band and no score: just the disc and the component shape (DESIGN.md §5.3). */
function smallProps(sticker, page) {
  const props = stickerProps(sticker, page);
  const score = props.score != null ? `, ${props.score} de ${props.maxScore}` : '';
  return { ...props, score: undefined, maxScore: undefined, ariaLabel: `Cromo ${sticker.number}, ${props.meta || 'conseguido'}, ${sticker.title}${score}` };
}

/**
 * "Tu álbum" in Inicio (DESIGN.md §7.3 AlbumStrip): total and bar, the six latest stickers and the slots of the
 * stickers that today's plan can win. Clicking a sticker opens its page in Logros.
 * @param {{ album: import('@tanstack/react-query').UseQueryResult<any>, plan?: any }} props
 */
export function AlbumStrip({ album, plan }) {
  const showSkeleton = useSkeletonGate(album.isPending);
  const data = album.data;
  const strip = data ? stripFor(data, plan) : null;

  return (
    <section aria-labelledby="album-title" className={styles.section}>
      <SectionHead
        title="Tu álbum"
        id="album-title"
        meta={
          <Link href="/achievements" className={styles.open}>
            Abrir
          </Link>
        }
      />
      {album.isError ? (
        <Banner
          kind="error"
          title="No he podido cargar el álbum"
          action={
            <Button size="sm" onClick={() => album.refetch()}>
              Reintentar
            </Button>
          }
        >
          {errorMessage(album.error)}
        </Banner>
      ) : !data ? (
        showSkeleton ? (
          <div className={styles.skeleton} aria-hidden="true">
            <Skeleton height={36} width="50%" />
            <div className={styles.grid}>
              {[0, 1, 2, 3].map((i) => (
                <Skeleton key={i} shape="sticker" width={64} />
              ))}
            </div>
          </div>
        ) : null
      ) : (
        <>
          <p className={styles.top}>
            <b className="t-num-xl">
              <AnimatedNumber value={data.obtained} from={0} />
            </b>
            <span>de {data.total} cromos</span>
          </p>
          <Progress id="album-total" value={data.total ? data.obtained / data.total : 0} label="Cromos conseguidos" valueText={`${data.obtained} de ${data.total}`} className={styles.bar} />
          <ul className={styles.grid} aria-label="Últimos cromos y los siguientes del plan">
            {strip.stickers.map((entry, i) => (
              <li key={`s${entry.number}`} className={styles.cell} style={{ '--i': i }}>
                {entry.sticker ? (
                  <Sticker size="s" {...smallProps(entry.sticker, entry.page)} href={`/achievements?page=${entry.pageId}`} />
                ) : (
                  <Sticker size="s" component={entry.component} number={entry.number} isNew={entry.isNew} href="/achievements" />
                )}
              </li>
            ))}
            {strip.slots.map((slot, i) => (
              <li key={`h${slot.number}`} className={styles.cell} style={{ '--i': strip.stickers.length + i }}>
                <Slot
                  size="s"
                  number={slot.number}
                  href={slot.href}
                  ariaLabel={`Cromo ${slot.number}, por conseguir${strip.empty ? '' : ': está en el plan de hoy'}`}
                />
              </li>
            ))}
          </ul>
          {strip.empty ? <p className={styles.hint}>Tu primer cromo sale de la primera tarea.</p> : null}
        </>
      )}
    </section>
  );
}
