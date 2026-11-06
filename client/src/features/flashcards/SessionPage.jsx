import { useCallback, useEffect, useReducer, useRef } from 'react';
import { useParams } from 'wouter';
import { Button } from '../../design/ui/Button.jsx';
import { Banner, EmptyState, Skeleton } from '../../design/ui/Feedback.jsx';
import { Progress } from '../../design/ui/Progress.jsx';
import { Icon } from '../../design/icons/Icon.jsx';
import { Kbd } from '../../design/ui/Tags.jsx';
import { useApi } from '../../lib/api/ApiProvider.jsx';
import { useSpeech } from '../../lib/speech/index.js';
import { errorMessage } from '../../lib/api/errors.js';
import { qk } from '../../lib/query/keys.js';
import { useRewardingMutation } from '../../lib/query/useRewardingMutation.js';
import { useQueryParams } from '../../lib/router/useQueryParams.js';
import { cx } from '../../lib/utils/cx.js';
import { formatXp } from '../../lib/utils/format.js';
import { plural } from '../../lib/utils/plural.js';
import { useSkeletonGate } from '../../lib/utils/useSkeletonGate.js';
import { Flashcard } from './Flashcard.jsx';
import { SpeakButton } from './SpeakButton.jsx';
import { pronunciationText, visibleFaceText } from './pronunciation.js';
import { useVocabCards, useVocabQueue } from './queries.js';
import { GRADES, dueLabel, gradeDays, initialState, sessionReducer, summarize } from './session.js';
import styles from './SessionPage.module.css';

const isTyping = (target) => target instanceof HTMLElement && (target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName));

/** The running session: card, grade buttons, keyboard and final summary. */
function Session({ queue, deck, deckLabel }) {
  const api = useApi();
  const [state, dispatch] = useReducer(sessionReducer, queue, initialState);
  const cardRef = useRef(null);
  const current = state.queue[state.index];
  const speech = useSpeech();
  const { speak, stop } = speech;

  const grade = useRewardingMutation(({ cardId, grade: value }) => api.gradeVocabCard(cardId, value), {
    extraInvalidate: [qk.vocab.all],
    onSuccess: (data, variables) => {
      dispatch({ type: 'grade', grade: variables.grade, requeue: data.requeue, xp: data.rewards?.xpGained ?? 0 });
    },
  });
  const busy = grade.isPending;

  const onGrade = useCallback(
    (value) => {
      if (busy || !state.flipped || state.done) return;
      grade.mutate({ cardId: state.queue[state.index].card.id, grade: value });
    },
    [busy, grade, state],
  );

  // Digits grade the flipped card; Space/Enter flip when nothing else has the focus.
  useEffect(() => {
    const onKey = (event) => {
      if (event.ctrlKey || event.metaKey || event.altKey || isTyping(event.target)) return;
      if (event.key === 'p' || event.key === 'P') {
        const shown = state.queue[state.index]?.card;
        if (shown && !state.done) {
          event.preventDefault();
          speak(visibleFaceText(shown, state.flipped));
        }
        return;
      }
      const option = GRADES.find((g) => g.key === event.key);
      if (option) {
        event.preventDefault();
        onGrade(option.value);
      } else if ((event.key === ' ' || event.key === 'Enter') && document.activeElement === document.body && !state.done) {
        event.preventDefault();
        dispatch({ type: 'flip' });
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onGrade, speak, state.done, state.flipped, state.index, state.queue]);

  // A new card must not keep talking about the previous one.
  useEffect(() => stop, [state.index, stop]);

  // Keep keyboard flow: every new card takes the focus.
  useEffect(() => {
    if (!state.done) cardRef.current?.focus({ preventScroll: true });
  }, [state.index, state.done]);

  const total = state.queue.length;
  const position = Math.min(state.index + 1, total);

  if (state.done) return <Summary state={state} deck={deck} />;

  return (
    <div className={styles.session}>
      <header className={styles.header}>
        <Button variant="ghost" icon="x" label="Salir de la sesión" href="/flashcards" />
        <div className={styles.progress}>
          <p className={cx(styles.counter, 'num')} aria-live="off">
            {position} de {total}
          </p>
          <Progress value={state.index / total} label="Progreso de la sesión" valueText={`${state.index} de ${total} tarjetas`} />
        </div>
        <span className={styles.xp} aria-label={`${state.xp} XP en esta sesión`}>
          {formatXp(state.xp)}
        </span>
      </header>

      <section className={styles.stage} aria-label="Tarjeta">
        <Flashcard
          key={`${state.index}-${current.card.id}`}
          ref={cardRef}
          card={current.card}
          flipped={state.flipped}
          isNew={current.isNew}
          deckLabel={deckLabel(current.card.deck)}
          onFlip={() => dispatch({ type: 'flip' })}
        />
        <div className={styles.speak} role="group" aria-label="Pronunciación">
          <SpeakButton speech={speech} text={pronunciationText(current.card)} label="Escuchar la pronunciación" />
          {state.flipped && current.card.example ? <SpeakButton speech={speech} text={current.card.example} label="Escuchar el ejemplo" /> : null}
        </div>
        <p className="sr-only" aria-live="polite">
          {state.flipped ? `Respuesta: ${current.card.back}. ${current.card.meaningEs}` : ''}
        </p>

        {grade.isError ? (
          <Banner kind="error" title="No se ha guardado tu nota" className={styles.error}>
            {errorMessage(grade.error)} Vuelve a pulsar una nota para reintentarlo.
          </Banner>
        ) : null}

        {state.flipped ? (
          <div className={styles.grades} role="group" aria-label="¿Qué tal ha ido?">
            {GRADES.map((g, i) => (
              <button
                key={g.value}
                type="button"
                className={cx(styles.grade, styles[g.value])}
                style={{ '--i': i }}
                disabled={busy}
                onClick={() => onGrade(g.value)}
              >
                <span className={styles.gradeLabel}>{g.label}</span>
                <span className={styles.gradeDue}>{dueLabel(gradeDays(g.value, current.srs))}</span>
                <Kbd className={styles.gradeKey}>{g.key}</Kbd>
              </button>
            ))}
          </div>
        ) : (
          <div className={styles.flipRow}>
            <Button variant="primary" size="lg" onClick={() => dispatch({ type: 'flip' })} iconAfter="replay">
              Ver la respuesta
            </Button>
            <p className={styles.keys}>
              <Kbd>Espacio</Kbd> para girar, <Kbd>1</Kbd> a <Kbd>4</Kbd> para calificar, <Kbd>P</Kbd> para escuchar
            </p>
          </div>
        )}
      </section>
    </div>
  );
}

function Summary({ state, deck }) {
  const summary = summarize(state);
  const empty = state.queue.length === 0;
  const byCard = new Map(state.queue.map((q) => [q.card.id, q.card]));
  if (empty) {
    return (
      <div className={styles.summary}>
        <EmptyState
          icon="cards"
          title="Hoy no te toca ninguna tarjeta"
          text="Vuelve mañana o prueba con otro mazo."
          action={
            <Button variant="primary" href="/flashcards">
              Volver a Vocabulario
            </Button>
          }
        />
      </div>
    );
  }
  return (
    <div className={styles.summary}>
      <div className={styles.stamp} aria-hidden="true">
        <Icon name="check" size={32} />
      </div>
      <h1 className="t-h2">Sesión terminada</h1>
      <p className={styles.big}>
        <span className="t-display num">{summary.unique}</span>
        <span>{plural(summary.unique, 'tarjeta', 'tarjetas').replace(/^\d+\s/, '')}</span>
        <span className={styles.xpTag}>{formatXp(summary.xp)}</span>
      </p>
      <ul className={styles.chips} aria-label="Resultado por nota">
        {GRADES.map((g) => (
          <li key={g.value} className={cx(styles.chip, styles[g.value])}>
            <b className="num">{summary.byGrade[g.value]}</b> {g.label}
          </li>
        ))}
      </ul>
      {summary.struggled.length ? (
        <section className={styles.struggled} aria-labelledby="struggled-title">
          <h2 className="t-h4" id="struggled-title">
            Para repasar mañana
          </h2>
          <ul>
            {summary.struggled.map((id) => (
              <li key={id} lang="en">
                <b>{byCard.get(id)?.front}</b> <span>{byCard.get(id)?.back}</span>
              </li>
            ))}
          </ul>
        </section>
      ) : (
        <p className={styles.praise}>Sin ninguna tarjeta fallada. Así se aprende.</p>
      )}
      <div className={styles.actions}>
        <Button variant="primary" href="/flashcards" size="lg">
          Volver a Vocabulario
        </Button>
        <Button variant="secondary" href="/review" size="lg">
          Ir a Repaso
        </Button>
      </div>
      <p className="sr-only" aria-live="polite">
        Sesión terminada en el mazo {deck ?? 'todos'}.
      </p>
    </div>
  );
}

/** `/flashcards/:deck?card=`: the study queue (due first, then new) or one given card. */
export default function SessionPage() {
  const { deck: deckParam } = useParams();
  const [params] = useQueryParams();
  const cardId = params.get('card');
  const deck = deckParam === 'all' ? undefined : deckParam;

  const queue = useVocabQueue({ deck }, { enabled: !cardId });
  const cards = useVocabCards(deck, { enabled: Boolean(cardId) });
  const active = cardId ? cards : queue;
  const showSkeleton = useSkeletonGate(active.isPending);

  const items = cardId
    ? (cards.data?.items ?? []).filter((i) => i.card.id === cardId).map((i) => ({ card: i.card, srs: i.srs, isNew: !i.srs }))
    : (queue.data?.items ?? []);
  const deckLabel = (id) => (deck ? '' : id);

  return (
    <div className={styles.page}>
      {active.isError ? (
        <div className={styles.center}>
          <Banner
            kind="error"
            title="No he podido cargar las tarjetas"
            action={
              <Button size="sm" onClick={() => active.refetch()}>
                Reintentar
              </Button>
            }
          >
            {errorMessage(active.error)}
          </Banner>
          <Button variant="ghost" href="/flashcards">
            Volver a Vocabulario
          </Button>
        </div>
      ) : !active.data ? (
        showSkeleton ? (
          <div className={styles.center} aria-hidden="true">
            <Skeleton height={280} width={440} />
          </div>
        ) : null
      ) : cardId && items.length === 0 ? (
        <div className={styles.summary}>
          <EmptyState icon="cards" title="No encuentro esa tarjeta" text="Puede que el mazo haya cambiado." action={<Button href="/flashcards">Volver a Vocabulario</Button>} />
        </div>
      ) : (
        <Session key={`${deck ?? 'all'}-${cardId ?? ''}`} queue={items} deck={deck} deckLabel={deckLabel} />
      )}
    </div>
  );
}
