import { Icon } from '../../design/icons/Icon.jsx';
import { Button } from '../../design/ui/Button.jsx';
import { Card } from '../../design/ui/Card.jsx';
import { Banner, EmptyState, Skeleton } from '../../design/ui/Feedback.jsx';
import { AnimatedNumber, Progress } from '../../design/ui/Progress.jsx';
import { errorMessage } from '../../lib/api/errors.js';
import { plural } from '../../lib/utils/plural.js';
import { useSkeletonGate } from '../../lib/utils/useSkeletonGate.js';
import { useReviewSummary } from '../plan/queries.js';
import styles from './ReviewPage.module.css';

function Stat({ label, value }) {
  return (
    <div>
      <dt>{label}</dt>
      <dd className="t-num">{value}</dd>
    </div>
  );
}

/** `/review`: what is due today, split into error cards and vocabulary, each with its entry point. */
export default function ReviewPage() {
  const query = useReviewSummary();
  const showSkeleton = useSkeletonGate(query.isPending);
  const data = query.data;
  const errors = data?.errors;
  const vocab = data?.vocab;
  const vocabToday = vocab ? vocab.due + vocab.newAvailable : 0;

  return (
    <div className={styles.page}>
      <header className={styles.head}>
        <h1 className="t-h2">Repaso</h1>
        <p className={styles.lead}>
          {data
            ? errors.due + vocabToday === 0
              ? 'Estás al día. Vuelve mañana o practica algo nuevo.'
              : 'Repasar justo antes de olvidar es lo que mejor funciona.'
            : 'Errores y vocabulario que vencen hoy.'}
        </p>
      </header>

      {query.isError ? (
        <Banner
          kind="error"
          title="No he podido cargar el repaso"
          action={
            <Button size="sm" onClick={() => query.refetch()}>
              Reintentar
            </Button>
          }
        >
          {errorMessage(query.error)}
        </Banner>
      ) : !data ? (
        showSkeleton ? (
          <div className={styles.grid} aria-hidden="true">
            <Skeleton height={260} />
            <Skeleton height={260} />
          </div>
        ) : null
      ) : (
        <div className={styles.grid}>
          <Card as="section" variant="well" aria-labelledby="errors-title" className={styles.panel}>
            <h2 className="t-h3" id="errors-title">
              Errores para hoy
            </h2>
            {errors.active === 0 && errors.retired === 0 ? (
              <EmptyState
                icon="shield-check"
                title="No tienes errores pendientes"
                text="Cuando falles una pregunta, vendrá aquí para que la repases justo antes de olvidarla."
                action={
                  <Button href="/practice" variant="secondary">
                    Ir a Práctica
                  </Button>
                }
              />
            ) : (
              <>
                <p className={styles.big}>
                  <span className="t-display num">
                    <AnimatedNumber value={errors.due} from={0} />
                  </span>
                  <span>{errors.due === 1 ? 'error vence hoy' : 'errores vencen hoy'}</span>
                </p>
                <Progress
                  value={errors.active + errors.retired > 0 ? errors.retired / (errors.active + errors.retired) : 0}
                  label="Errores retirados"
                  valueText={`${errors.retired} de ${errors.active + errors.retired}`}
                />
                <dl className={styles.stats}>
                  <Stat label="Vencidos" value={errors.due} />
                  <Stat label="Activos" value={errors.active} />
                  <Stat label="Retirados" value={errors.retired} />
                </dl>
                {errors.due > 0 ? (
                  <Button variant="primary" size="lg" icon="play" href="/review/errors/play?return=%2Freview">
                    Empezar errores
                  </Button>
                ) : (
                  <p className={styles.done}>
                    <Icon name="check-circle" size={20} /> Nada vence hoy. Tus {plural(errors.active, 'error activo', 'errores activos')} vuelven en su fecha.
                  </p>
                )}
              </>
            )}
          </Card>

          <Card as="section" variant="well" aria-labelledby="vocab-title" className={styles.panel}>
            <h2 className="t-h3" id="vocab-title">
              Vocabulario para hoy
            </h2>
            <p className={styles.big}>
              <span className="t-display num">
                <AnimatedNumber value={vocabToday} from={0} />
              </span>
              <span>{vocabToday === 1 ? 'tarjeta' : 'tarjetas'}</span>
              {vocab.newAvailable > 0 ? <span className={styles.new}>{vocab.newAvailable} nuevas</span> : null}
            </p>
            <Progress
              value={vocab.total ? vocab.learning / vocab.total : 0}
              label="Vocabulario en aprendizaje"
              valueText={`${vocab.learning} de ${vocab.total}`}
            />
            <dl className={styles.stats}>
              <Stat label="Para repasar" value={vocab.due} />
              <Stat label="En aprendizaje" value={vocab.learning} />
              <Stat label="Total" value={vocab.total} />
            </dl>
            {vocabToday > 0 ? (
              <Button variant="primary" size="lg" icon="play" href="/flashcards">
                Empezar tarjetas
              </Button>
            ) : (
              <p className={styles.done}>
                <Icon name="check-circle" size={20} /> Hoy no te toca ninguna tarjeta. Vuelve mañana.
              </p>
            )}
          </Card>
        </div>
      )}
    </div>
  );
}
