import { Icon } from '../../design/icons/Icon.jsx';
import { Button } from '../../design/ui/Button.jsx';
import { Card } from '../../design/ui/Card.jsx';
import { Banner, EmptyState, Skeleton } from '../../design/ui/Feedback.jsx';
import { Progress } from '../../design/ui/Progress.jsx';
import { errorMessage } from '../../lib/api/errors.js';
import { plural } from '../../lib/utils/plural.js';
import { useSkeletonGate } from '../../lib/utils/useSkeletonGate.js';
import { useDecks } from './queries.js';
import styles from './DecksPage.module.css';

/** `/flashcards`: the decks, with what is new today, due and learned. */
export default function DecksPage() {
  const decks = useDecks();
  const showSkeleton = useSkeletonGate(decks.isPending);
  const items = decks.data?.items ?? [];
  const totalDue = items.reduce((n, d) => n + d.due, 0);
  const totalNew = items.reduce((n, d) => n + d.newAvailable, 0);

  return (
    <div className={styles.page}>
      <header className={styles.head}>
        <div>
          <h1 className="t-h2">Vocabulario</h1>
          <p className={styles.lead}>
            {decks.data
              ? totalDue + totalNew === 0
                ? 'Hoy no te toca ninguna tarjeta.'
                : `Hoy tienes ${plural(totalDue, 'tarjeta', 'tarjetas')} para repasar y ${plural(totalNew, 'nueva', 'nuevas')}.`
              : 'Tarjetas con repaso espaciado: las que fallas vuelven antes.'}
          </p>
        </div>
        {items.length > 1 && totalDue + totalNew > 0 ? (
          <Button variant="primary" icon="play" href="/flashcards/all">
            Estudiar todos los mazos
          </Button>
        ) : null}
      </header>

      {decks.isError ? (
        <Banner
          kind="error"
          title="No he podido cargar los mazos"
          action={
            <Button size="sm" onClick={() => decks.refetch()}>
              Reintentar
            </Button>
          }
        >
          {errorMessage(decks.error)}
        </Banner>
      ) : !decks.data ? (
        showSkeleton ? (
          <div className={styles.grid} aria-hidden="true">
            {[0, 1, 2].map((i) => (
              <Skeleton key={i} height={220} />
            ))}
          </div>
        ) : null
      ) : items.length === 0 ? (
        <EmptyState icon="cards" title="Aún no hay mazos" text="El contenido de vocabulario no se ha cargado. Revisa que la carpeta content esté completa." />
      ) : (
        <ul className={styles.grid} aria-label="Mazos">
          {items.map((deck, i) => {
            const pending = deck.due + deck.newAvailable;
            return (
              <li key={deck.deck} className={styles.item} style={{ '--i': i }}>
                <Card variant="outline" className={styles.deck}>
                  <div className={styles.titleRow}>
                    <span className={styles.cover} aria-hidden="true">
                      <Icon name="cards" size={24} />
                    </span>
                    <div>
                      <h2 className="t-h3">{deck.titleEs}</h2>
                      <p className={styles.en} lang="en">
                        {deck.title}
                      </p>
                    </div>
                  </div>
                  <p className={styles.desc}>{deck.descriptionEs}</p>
                  <dl className={styles.stats}>
                    <div>
                      <dt>Nuevas hoy</dt>
                      <dd className="t-num-xl">{deck.newAvailable}</dd>
                    </div>
                    <div>
                      <dt>Para repasar</dt>
                      <dd className="t-num-xl">{deck.due}</dd>
                    </div>
                    <div>
                      <dt>Dominadas</dt>
                      <dd className="t-num-xl">{deck.learned}</dd>
                    </div>
                  </dl>
                  <Progress
                    value={deck.total ? deck.learned / deck.total : 0}
                    label={`Mazo ${deck.titleEs} aprendido`}
                    valueText={`${deck.learned} de ${deck.total}`}
                  />
                  <Button variant={pending > 0 ? 'primary' : 'secondary'} href={`/flashcards/${deck.deck}`} icon="play" block>
                    {pending > 0 ? `Estudiar ${plural(pending, 'tarjeta', 'tarjetas')}` : 'Repasar de todos modos'}
                  </Button>
                </Card>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
