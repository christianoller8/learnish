import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { Banner, Button, Icon, Skeleton, Switch } from '../../design/index.js';
import { useApi } from '../../lib/api/ApiProvider.jsx';
import { ApiError, errorMessage } from '../../lib/api/errors.js';
import { qk } from '../../lib/query/keys.js';
import { useAiSettings } from '../../lib/query/hooks.js';
import { toast } from '../../lib/toast/store.js';
import { formatClock } from '../../lib/utils/format.js';
import { aiErrorInfo } from './aiErrors.js';
import { WRITING_CRITERIA } from './rubric.js';
import styles from './AiFeedbackPanel.module.css';

const CATEGORY_LABEL = { grammar: 'Gramática', vocabulary: 'Vocabulario', spelling: 'Ortografía', punctuation: 'Puntuación', register: 'Registro', cohesion: 'Cohesión' };
const LEVEL_LABEL = { 'below-B2': 'Por debajo de B2', B2: 'B2', C1: 'C1' };

/** Result of a correction: scores, summary, corrections and upgrades. */
export function AiFeedbackResult({ feedback, model }) {
  return (
    <div className={styles.result}>
      <div className={styles.scores}>
        {WRITING_CRITERIA.map((criterion) => {
          const entry = feedback.scores[criterion.id];
          return (
            <div key={criterion.id} className={styles.score}>
              <div className={styles.scoreTop}>
                <b lang="en">{criterion.name}</b>
                <span className={styles.points}>
                  <b className="num">{entry.score}</b>/5
                </span>
              </div>
              <p>{entry.justificationEs}</p>
            </div>
          );
        })}
      </div>
      <p className={styles.overall}>{feedback.overallEs}</p>
      <p className={styles.level}>
        <Icon name="target" size={16} />
        Nivel estimado: <b>{LEVEL_LABEL[feedback.estimatedLevel] ?? feedback.estimatedLevel}</b>
      </p>
      <div className={styles.lists}>
        {feedback.strengthsEs.length > 0 && (
          <section>
            <h4 className="t-h4">Lo que has hecho bien</h4>
            <ul>
              {feedback.strengthsEs.map((item) => (
                <li key={item}>
                  <Icon name="check-circle" size={16} className={styles.good} />
                  {item}
                </li>
              ))}
            </ul>
          </section>
        )}
        {feedback.improvementsEs.length > 0 && (
          <section>
            <h4 className="t-h4">Qué mejorar</h4>
            <ul>
              {feedback.improvementsEs.map((item) => (
                <li key={item}>
                  <Icon name="trend-up" size={16} className={styles.better} />
                  {item}
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
      {feedback.taskCompletionEs && (
        <section>
          <h4 className="t-h4">Respuesta a la tarea</h4>
          <p className={styles.plain}>{feedback.taskCompletionEs}</p>
        </section>
      )}
      {feedback.corrections.length > 0 && (
        <section>
          <h4 className="t-h4">Correcciones</h4>
          <ul className={styles.cards}>
            {feedback.corrections.map((c, index) => (
              <li key={index} className={styles.card}>
                <span className={styles.category}>{CATEGORY_LABEL[c.category] ?? c.category}</span>
                <p className={styles.fix} lang="en">
                  <s>{c.original}</s> <Icon name="arrow-right" size={16} /> <b>{c.corrected}</b>
                </p>
                <p className={styles.plain}>{c.explanationEs}</p>
              </li>
            ))}
          </ul>
        </section>
      )}
      {feedback.upgrades.length > 0 && (
        <section>
          <h4 className="t-h4">Para sonar más natural</h4>
          <ul className={styles.cards}>
            {feedback.upgrades.map((u, index) => (
              <li key={index} className={styles.card}>
                <p className={styles.fix} lang="en">
                  {u.original} <Icon name="arrow-right" size={16} /> <b>{u.suggestion}</b>
                </p>
                <p className={styles.plain}>{u.whyEs}</p>
              </li>
            ))}
          </ul>
        </section>
      )}
      {model && <p className={styles.model}>Corregido por {model}.</p>}
    </div>
  );
}

/** Elapsed seconds while the correction runs (it can take up to 150 s). */
function Elapsed() {
  const [seconds, setSeconds] = useState(0);
  useEffect(() => {
    const timer = setInterval(() => setSeconds((s) => s + 1), 1000);
    return () => clearInterval(timer);
  }, []);
  return <span className="num">{formatClock(seconds)}</span>;
}

/**
 * Feedback with AI (ARCHITECTURE §6.11, DESIGN.md AiFeedbackPanel): no key (to Settings), no consent
 * (switch and explanation), ready (with cost and daily use), loading (up to 150 s), result and the error states.
 * @param {{ submission: { id: number, ai: { status: string, feedback: any, model: string|null, errorCode: string|null } } }} props
 */
export function AiFeedbackPanel({ submission }) {
  const api = useApi();
  const queryClient = useQueryClient();
  const settings = useAiSettings();
  const [running, setRunning] = useState(false);
  const [error, setError] = useState(null);
  const [consenting, setConsenting] = useState(false);

  const serverPending = submission.ai.status === 'pending';
  const feedback = submission.ai.status === 'done' ? submission.ai.feedback : null;
  const storedError = submission.ai.status === 'error' && submission.ai.errorCode ? { code: submission.ai.errorCode } : null;
  const shownError = error ?? storedError;

  // A correction already running on the server (started before a reload) finishes by itself: poll for it.
  useEffect(() => {
    if (!serverPending || running) return undefined;
    const timer = setInterval(() => queryClient.invalidateQueries({ queryKey: qk.writing.submission(submission.id) }), 5000);
    return () => clearInterval(timer);
  }, [serverPending, running, queryClient, submission.id]);

  const request = async () => {
    setRunning(true);
    setError(null);
    try {
      const data = await api.requestAiFeedback(submission.id);
      queryClient.setQueryData(qk.writing.submission(submission.id), { submission: data.submission });
    } catch (err) {
      setError(err instanceof ApiError ? { code: err.code, message: err.message, details: err.details } : { code: 'UNKNOWN', message: errorMessage(err) });
    } finally {
      setRunning(false);
      queryClient.invalidateQueries({ queryKey: qk.settings.ai });
      queryClient.invalidateQueries({ queryKey: qk.writing.submission(submission.id) });
    }
  };

  const giveConsent = async () => {
    setConsenting(true);
    try {
      await api.updateProfile({ aiConsent: true });
      await Promise.all([queryClient.invalidateQueries({ queryKey: qk.profile }), queryClient.invalidateQueries({ queryKey: qk.settings.ai })]);
    } catch (err) {
      toast({ kind: 'error', title: 'No he podido guardar tu consentimiento', body: errorMessage(err), key: 'ai-consent' });
    } finally {
      setConsenting(false);
    }
  };

  const ai = settings.data;
  let body;
  if (feedback) {
    body = <AiFeedbackResult feedback={feedback} model={submission.ai.model} />;
  } else if (running || serverPending) {
    body = (
      <div className={styles.loading} role="status" aria-live="polite">
        <p className={styles.loadingTitle}>
          <Icon name="loader" size={20} className={styles.spin} />
          Leyendo tu redacción… <Elapsed />
        </p>
        <p className={styles.plain}>Claude puede tardar hasta dos minutos. Puedes seguir en esta página.</p>
        <div className={styles.skeleton} aria-hidden="true">
          <Skeleton height={16} width="90%" />
          <Skeleton height={16} width="75%" />
          <Skeleton height={16} width="82%" />
        </div>
      </div>
    );
  } else if (settings.isPending) {
    body = <Skeleton height={64} />;
  } else if (settings.isError) {
    body = (
      <Banner kind="error" title="No he podido leer tus ajustes de IA" action={<Button size="sm" onClick={() => settings.refetch()}>Reintentar</Button>}>
        {errorMessage(settings.error)}
      </Banner>
    );
  } else if (!ai.configured) {
    body = (
      <Banner kind="info" title="Falta tu clave de Anthropic" action={<Button size="sm" variant="secondary" href="/settings">Ir a Ajustes</Button>}>
        Para pedir feedback con IA guarda tu clave de API en Ajustes. Se queda solo en este PC.
      </Banner>
    );
  } else if (!ai.consent) {
    body = (
      <div className={styles.consent}>
        <p className={styles.plain}>
          Tu redacción se enviará a Anthropic para generar el feedback. No se envía nada más. Puedes retirar el permiso en Ajustes.
        </p>
        <div className={styles.consentRow}>
          <Switch id="ai-consent" checked={false} onChange={giveConsent} label="Doy mi consentimiento para enviar mi texto a Anthropic" disabled={consenting} />
          <label htmlFor="ai-consent">Doy mi consentimiento para enviar mi texto a Anthropic</label>
        </div>
      </div>
    );
  } else {
    body = (
      <div className={styles.ready}>
        <p className={styles.plain}>
          Claude puntúa tu texto con los cuatro criterios, marca correcciones y propone mejoras. Cuesta unos {ai.costEstimateUsd} US$ por corrección.
        </p>
        <div className={styles.readyRow}>
          <Button variant="primary" icon="message-check" onClick={request} disabled={ai.usedToday >= ai.dailyLimit}>
            Pedir feedback con IA
          </Button>
          <span className={styles.usage}>
            Hoy: <b className="num">{ai.usedToday}</b> de {ai.dailyLimit}
          </span>
        </div>
      </div>
    );
  }

  const info = shownError ? aiErrorInfo(shownError.code, shownError.details, shownError.message) : null;
  return (
    <section className={styles.panel} aria-labelledby="ai-feedback-title">
      <h2 id="ai-feedback-title" className="t-h3">
        <Icon name="message-check" size={22} /> Feedback con IA
      </h2>
      {info && !running && !feedback && (
        <Banner
          kind="error"
          title="No disponible ahora"
          action={
            info.settings ? (
              <Button size="sm" variant="secondary" href="/settings">
                Ir a Ajustes
              </Button>
            ) : info.retry ? (
              <Button size="sm" variant="secondary" onClick={request}>
                Reintentar
              </Button>
            ) : null
          }
        >
          {info.message}
        </Banner>
      )}
      {body}
    </section>
  );
}
