import { useQuery } from '@tanstack/react-query';
import { useMemo, useState } from 'react';
import { Banner, Button, ComponentChip, EmptyState, Icon, Skeleton } from '../../../design/index.js';
import { useApi } from '../../../lib/api/ApiProvider.jsx';
import { errorMessage } from '../../../lib/api/errors.js';
import { qk } from '../../../lib/query/keys.js';
import { useRewardingMutation } from '../../../lib/query/useRewardingMutation.js';
import { navigate } from '../../../lib/router/hashLocation.js';
import { useQueryParams } from '../../../lib/router/useQueryParams.js';
import { useSound } from '../../../lib/sound/useSound.js';
import { toast } from '../../../lib/toast/store.js';
import { dayKey, daysBetween } from '../../../lib/utils/dates.js';
import { plural } from '../../../lib/utils/plural.js';
import { useSkeletonGate } from '../../../lib/utils/useSkeletonGate.js';
import { soundForResults } from '../answerSound.js';
import { isAnswered, chipState } from '../answerState.js';
import { safeReturn } from '../returnTo.js';
import { routeForTask, typeLabel } from '../taskMeta.js';
import { Feedback } from '../player/Feedback.jsx';
import { FlagDialog } from '../player/FlagDialog.jsx';
import { Navigator } from '../player/Navigator.jsx';
import { PlayerHeader } from '../player/PlayerHeader.jsx';
import { formatOfContext, SingleQuestion } from './SingleQuestion.jsx';
import { ExtractAudio } from '../../listening/ExtractAudio.jsx';
import styles from './review.module.css';

/** "Vuelve en 3 días", "Vuelve mañana" or "Retirada: ya no volverá". Pure, for tests. */
export function nextReviewText(card, today) {
  if (!card) return '';
  if (card.retired) return 'Retirada: ya no volverá.';
  const days = daysBetween(today, card.dueDay);
  if (days <= 0) return 'Vuelve hoy.';
  if (days === 1) return 'Vuelve mañana.';
  return `Vuelve en ${plural(days, 'día', 'días')}.`;
}

/** `/review/errors/play?return=`: the due error queue, one question per screen with its minimal context. */
export default function ErrorReviewPage() {
  const api = useApi();
  const [params] = useQueryParams();
  const returnTo = safeReturn(params.get('return'), '/review');
  const queue = useQuery({
    queryKey: qk.review.errorQueue(20),
    queryFn: ({ signal }) => api.getErrorQueue({ limit: 20 }, { signal }),
    staleTime: Infinity,
    refetchOnWindowFocus: false,
  });
  const showSkeleton = useSkeletonGate(queue.isPending);
  const items = useMemo(() => queue.data?.items ?? [], [queue.data]);

  if (queue.isError) {
    return (
      <div className={styles.centered}>
        <Banner kind="error" title="No he podido cargar tus errores" action={<Button size="sm" onClick={() => queue.refetch()}>Reintentar</Button>}>
          {errorMessage(queue.error)}
        </Banner>
      </div>
    );
  }
  if (queue.isPending) {
    return (
      <div className={styles.centered} aria-busy="true">
        {showSkeleton && <Skeleton height={220} />}
      </div>
    );
  }
  if (items.length === 0) {
    return (
      <div className={styles.centered}>
        <EmptyState icon="check-circle" title="Nada que repasar hoy" text="Cuando falles una pregunta, volverá aquí en el momento justo." action={<Button variant="primary" href={returnTo}>Volver</Button>} />
      </div>
    );
  }
  return <Session items={items} returnTo={returnTo} />;
}

function Session({ items, returnTo }) {
  const api = useApi();
  const [index, setIndex] = useState(0);
  const [answers, setAnswers] = useState({});
  const [outcomes, setOutcomes] = useState({}); // cardId -> { result, card, xp }
  const [skipped, setSkipped] = useState(() => new Set());
  const [flagTarget, setFlagTarget] = useState(null);
  const [done, setDone] = useState(false);
  const { play: playSound } = useSound();
  const today = dayKey();

  const answer = useRewardingMutation(({ cardId, response }) => api.answerErrorCard(cardId, response), {
    onSuccess: (data, { cardId }) => {
      setOutcomes((prev) => ({ ...prev, [cardId]: { result: data.result, card: data.card, xp: data.rewards?.xpGained ?? 0 } }));
      const sound = soundForResults([data.result]);
      if (sound) playSound(sound);
    },
    onError: (error) => toast({ kind: 'error', title: 'No he podido corregir', body: errorMessage(error), key: 'error-review' }),
  });

  const item = items[index];
  const outcome = outcomes[item.cardId];
  const format = item.reviewMode === 'item' ? formatOfContext(item.context) : null;
  const value = answers[item.cardId];
  const last = index === items.length - 1;

  const submit = () => {
    if (!isAnswered(value) && format !== 'text' && format !== 'kwt') return;
    answer.mutate({ cardId: item.cardId, response: format === 'choice' ? { choice: value.choice } : { text: value?.text ?? '' } });
  };
  const setValue = (response) => {
    if (outcome) return;
    setAnswers((prev) => ({ ...prev, [item.cardId]: response }));
    if (format === 'choice') answer.mutate({ cardId: item.cardId, response });
  };
  const next = () => (last ? setDone(true) : setIndex(index + 1));

  const chips = items.map((it) => ({
    key: String(it.cardId),
    label: items.indexOf(it) + 1,
    state: skipped.has(it.cardId) ? 'answered' : chipState({ id: String(it.cardId) }, answers[it.cardId], outcomes[it.cardId]?.result),
  }));

  if (done) {
    const answered = items.filter((it) => outcomes[it.cardId]);
    const right = answered.filter((it) => outcomes[it.cardId].result.correct).length;
    const retired = answered.filter((it) => outcomes[it.cardId].card?.retired).length;
    return (
      <div className={styles.centered}>
        <h1 className="t-h2">Repaso terminado</h1>
        <p className={`t-lead ${styles.summary}`}>
          {answered.length === 0 ? 'No has respondido ninguna.' : `${right} de ${answered.length} bien${retired ? `, ${plural(retired, 'retirada', 'retiradas')}` : ''}.`}
        </p>
        <div className={styles.doneActions}>
          <Button variant="primary" href={returnTo}>
            Volver
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className={styles.root}>
      <PlayerHeader
        onExit={() => navigate(returnTo)}
        crumbs="Repaso / Errores"
        title={`Pregunta ${index + 1} de ${items.length}`}
        navigator={<Navigator items={chips} current={index} onSelect={setIndex} label="Errores de la cola" />}
      />
      <main className={styles.card} aria-label="Pregunta de repaso">
        <div className={styles.meta}>
          <span className={styles.from}>
            <span lang="en">{item.taskTitle}</span> · {typeLabel(item.taskType).part}
          </span>
          <span className={styles.box}>Caja {item.box}</span>
          {item.component && <ComponentChip component={item.component} />}
        </div>

        {item.reviewMode === 'task' ? (
          <div className={styles.taskMode}>
            <Icon name="layers" size={32} />
            <h2 className="t-h3">Esta pregunta se repasa con su tarea completa</h2>
            <p className="t-body">Es de un texto largo o de un audio: necesitas el contexto entero. Las preguntas que vuelvas a responder actualizan sus tarjetas igual.</p>
            <Button variant="primary" iconAfter="arrow-right" href={routeForTask(item.taskType, item.taskId, { mode: 'review', return: '/review/errors/play' })}>
              Abrir «{item.taskTitle}»
            </Button>
          </div>
        ) : (
          <>
            <SingleQuestion
              item={item}
              context={item.context}
              value={value}
              result={outcome?.result}
              disabled={answer.isPending}
              onChange={setValue}
              onEnter={submit}
              audio={item.context.kind === 'listening-extract' ? <ExtractAudio script={item.context.script} /> : null}
            />
            <Feedback
              result={outcome?.result}
              optionTexts={item.context.options}
              xp={outcome?.xp}
              explain
              onFlag={(result) => setFlagTarget({ taskId: item.taskId, questionId: result.questionId, response: value?.text })}
            />
            {outcome && (
              <p className={styles.next} role="status">
                <Icon name={outcome.card?.retired ? 'check-circle' : 'repeat-clock'} size={18} />
                {nextReviewText(outcome.card, today)}
              </p>
            )}
          </>
        )}

        <div className={styles.actions}>
          {item.reviewMode === 'task' ? (
            <Button
              variant="ghost"
              onClick={() => {
                setSkipped((prev) => new Set(prev).add(item.cardId));
                next();
              }}
            >
              {last ? 'Terminar' : 'Saltar'}
            </Button>
          ) : outcome ? (
            <Button variant="primary" iconAfter={last ? 'check' : 'arrow-right'} onClick={next} data-autofocus>
              {last ? 'Terminar repaso' : 'Siguiente'}
            </Button>
          ) : format === 'text' || format === 'kwt' ? (
            <Button variant="primary" loading={answer.isPending} onClick={submit}>
              Comprobar
            </Button>
          ) : null}
        </div>
      </main>
      <FlagDialog target={flagTarget} onClose={() => setFlagTarget(null)} />
    </div>
  );
}
