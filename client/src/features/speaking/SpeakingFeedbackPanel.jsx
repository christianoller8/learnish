import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useMemo, useState } from 'react';
import { Banner, Button, Icon, Skeleton, Switch } from '../../design/index.js';
import { useApi } from '../../lib/api/ApiProvider.jsx';
import { ApiError, errorMessage } from '../../lib/api/errors.js';
import { useAiSettings } from '../../lib/query/hooks.js';
import { qk } from '../../lib/query/keys.js';
import { toast } from '../../lib/toast/store.js';
import { dayKey, formatShortDate } from '../../lib/utils/dates.js';
import { formatClock } from '../../lib/utils/format.js';
import { plural } from '../../lib/utils/plural.js';
import { aiErrorInfo } from '../writing/aiErrors.js';
import shared from '../writing/AiFeedbackPanel.module.css';
import styles from './SpeakingFeedbackPanel.module.css';

/** Minimum words (all takes together) the server accepts for a feedback. */
export const MIN_WORDS = 20;
/** Most takes sent in one feedback. */
export const MAX_TAKES = 8;

const CRITERIA = [
  { id: 'grammarVocabulary', name: 'Grammar and Vocabulary' },
  { id: 'discourseManagement', name: 'Discourse Management' },
  { id: 'interactiveCommunication', name: 'Interactive Communication' },
  { id: 'globalAchievement', name: 'Global Achievement' },
];
const CATEGORY_LABEL = { grammar: 'Gramática', vocabulary: 'Vocabulario', 'word-choice': 'Elección de palabras', cohesion: 'Cohesión', register: 'Registro' };

/**
 * The takes a feedback is asked for: the latest ones with a transcript (at most 8) and their words.
 * @param {{ id: number, createdAt: number, transcript?: { wordCount: number } | null }[]} recordings
 */
export function feedbackCandidates(recordings) {
  const takes = [...recordings]
    .filter((r) => r.transcript?.text)
    .sort((a, b) => b.createdAt - a.createdAt || b.id - a.id)
    .slice(0, MAX_TAKES);
  return { takes, words: takes.reduce((sum, r) => sum + (r.transcript.wordCount ?? 0), 0) };
}

/** Message and next step for each failure of the Speaking feedback flow. */
export function speakingErrorInfo(code, details, fallback) {
  switch (code) {
    case 'TRANSCRIPT_TOO_SHORT':
      return { message: `Hacen falta al menos ${MIN_WORDS} palabras entre todas las transcripciones.`, retry: false, settings: false };
    case 'TRANSCRIPT_MISSING':
      return { message: 'Alguna de las tomas no tiene transcripción. Escríbela o corrígela y vuelve a pedirlo.', retry: false, settings: false };
    case 'AI_KEY_MISSING':
      return { message: 'Guarda tu clave de API en Ajustes para pedir feedback con IA.', retry: false, settings: true };
    case 'AI_CONSENT_REQUIRED':
      return { message: 'Tus transcripciones se enviarán a Anthropic. Dalo por bueno en Ajustes.', retry: false, settings: true };
    case 'AI_DAILY_LIMIT':
      return { message: 'Has llegado al límite de 10 feedbacks de Speaking de hoy. Mañana podrás pedir más.', retry: false, settings: false };
    case 'AI_IN_PROGRESS':
      return { message: 'Ya hay un feedback en curso para esta tarea.', retry: false, settings: false };
    case 'AI_REFUSED':
      return { message: 'Claude no ha podido evaluar estas transcripciones.', retry: false, settings: false };
    default:
      return aiErrorInfo(code, details, fallback);
  }
}

/** Elapsed time while Claude works (it can take up to two minutes). */
function Elapsed() {
  const [seconds, setSeconds] = useState(0);
  useEffect(() => {
    const timer = setInterval(() => setSeconds((s) => s + 1), 1000);
    return () => clearInterval(timer);
  }, []);
  return <span className="num">{formatClock(seconds)}</span>;
}

/** One feedback: four criteria, a fixed Pronunciation row, corrections and useful language. */
export function SpeakingFeedbackResult({ record }) {
  const { feedback } = record;
  return (
    <div className={shared.result}>
      <div className={shared.scores}>
        {CRITERIA.map((criterion) => {
          const entry = feedback.scores[criterion.id];
          return (
            <div key={criterion.id} className={shared.score}>
              <div className={shared.scoreTop}>
                <b lang="en">{criterion.name}</b>
                <span className={shared.points}>
                  <b className="num">{entry.score}</b>/5
                </span>
              </div>
              <p>{entry.justificationEs}</p>
            </div>
          );
        })}
        <div className={`${shared.score} ${styles.pronunciation}`}>
          <p>
            <b lang="en">Pronunciation</b>: no se evalúa a partir de un texto
          </p>
        </div>
      </div>
      <p className={shared.overall}>{feedback.overallEs}</p>
      <div className={shared.lists}>
        {feedback.strengthsEs.length > 0 && (
          <section>
            <h4 className="t-h4">Lo que has hecho bien</h4>
            <ul>
              {feedback.strengthsEs.map((item) => (
                <li key={item}>
                  <Icon name="check-circle" size={16} className={shared.good} />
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
                  <Icon name="trend-up" size={16} className={shared.better} />
                  {item}
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
      {feedback.taskAchievementEs && (
        <section>
          <h4 className="t-h4">Respuesta a la tarea</h4>
          <p className={shared.plain}>{feedback.taskAchievementEs}</p>
        </section>
      )}
      {feedback.corrections.length > 0 && (
        <section>
          <h4 className="t-h4">Correcciones</h4>
          <ul className={shared.cards}>
            {feedback.corrections.map((c, index) => (
              <li key={index} className={shared.card}>
                <span className={shared.category}>{CATEGORY_LABEL[c.category] ?? c.category}</span>
                <p className={shared.fix} lang="en">
                  <s>{c.original}</s> <Icon name="arrow-right" size={16} /> <b>{c.corrected}</b>
                </p>
                <p className={shared.plain}>{c.explanationEs}</p>
              </li>
            ))}
          </ul>
        </section>
      )}
      {feedback.usefulLanguage.length > 0 && (
        <section>
          <h4 className="t-h4">Frases útiles para la próxima vez</h4>
          <ul className={shared.cards}>
            {feedback.usefulLanguage.map((item, index) => (
              <li key={index} className={shared.card}>
                <p className={styles.phrase} lang="en">
                  {item.phrase}
                </p>
                <p className={shared.plain}>{item.whenEs}</p>
              </li>
            ))}
          </ul>
        </section>
      )}
      {feedback.transcriptCaveatEs && <p className={styles.caveat}>{feedback.transcriptCaveatEs}</p>}
      {record.transcripts?.length > 0 && (
        <details className={styles.analysed}>
          <summary>
            Lo que analizó Claude ({plural(record.transcripts.reduce((sum, t) => sum + t.wordCount, 0), 'palabra', 'palabras')})
          </summary>
          <ul>
            {record.transcripts.map((t) => (
              <li key={t.recordingId} lang="en">
                {t.text}
              </li>
            ))}
          </ul>
        </details>
      )}
      <p className={shared.model}>
        Evaluado por {record.model} · {formatShortDate(dayKey(new Date(record.createdAt)))}
      </p>
    </div>
  );
}

/**
 * Feedback with AI on the transcripts of a Speaking task (R19): no key (Settings), no consent (switch), too few
 * words, ready (cost and daily use), loading (up to 2 minutes), the latest result and the history of earlier ones.
 * @param {{ taskId: string, recordings: { id: number, createdAt: number, transcript?: any }[] }} props
 */
export function SpeakingFeedbackPanel({ taskId, recordings }) {
  const api = useApi();
  const queryClient = useQueryClient();
  const settings = useAiSettings();
  const history = useQuery({ queryKey: qk.speaking.feedback(taskId), queryFn: ({ signal }) => api.listSpeakingFeedback({ taskId }, { signal }) });
  const [running, setRunning] = useState(false);
  const [error, setError] = useState(null);
  const [consenting, setConsenting] = useState(false);
  const { takes, words } = useMemo(() => feedbackCandidates(recordings), [recordings]);

  const request = async () => {
    setRunning(true);
    setError(null);
    try {
      await api.requestSpeakingFeedback({ taskId, recordingIds: takes.map((t) => t.id) });
      await queryClient.invalidateQueries({ queryKey: qk.speaking.feedback(taskId) });
    } catch (err) {
      setError(err instanceof ApiError ? { code: err.code, message: err.message, details: err.details } : { code: 'UNKNOWN', message: errorMessage(err) });
    } finally {
      setRunning(false);
      queryClient.invalidateQueries({ queryKey: qk.settings.ai });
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
  const usage = ai?.features?.find((f) => f.id === 'speaking');
  const dailyLimit = usage?.dailyLimit ?? ai?.dailyLimit;
  const usedToday = usage?.usedToday ?? ai?.usedToday ?? 0;
  const items = history.data?.items ?? [];
  const [latest, ...older] = items;

  let body;
  if (running) {
    body = (
      <div className={shared.loading} role="status" aria-live="polite">
        <p className={shared.loadingTitle}>
          <Icon name="loader" size={20} className={shared.spin} />
          Claude está leyendo tus transcripciones… <Elapsed />
        </p>
        <p className={shared.plain}>Puede tardar hasta dos minutos. Puedes seguir en esta página.</p>
        <div className={shared.skeleton} aria-hidden="true">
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
      <div className={shared.consent}>
        <p className={shared.plain}>Tus transcripciones se enviarán a Anthropic para generar el feedback. No se envía audio ni nada más. Puedes retirar el permiso en Ajustes.</p>
        <div className={shared.consentRow}>
          <Switch id="speaking-ai-consent" checked={false} onChange={giveConsent} label="Doy mi consentimiento para enviar mis transcripciones a Anthropic" disabled={consenting} />
          <label htmlFor="speaking-ai-consent">Doy mi consentimiento para enviar mis transcripciones a Anthropic</label>
        </div>
      </div>
    );
  } else {
    const short = words < MIN_WORDS;
    body = (
      <div className={shared.ready}>
        <p className={shared.plain}>
          Claude evalúa Grammar and Vocabulary, Discourse Management, Interactive Communication y Global Achievement a partir de {plural(takes.length, 'toma', 'tomas')} ({plural(words, 'palabra', 'palabras')}). La pronunciación no se evalúa. Cuesta unos {usage?.costEstimateUsd ?? '0,05–0,15'} US$ por feedback.
        </p>
        {short && (
          <p className={styles.short} role="status">
            Hacen falta al menos {MIN_WORDS} palabras en total: llevas {words}. Graba otra toma o completa la transcripción.
          </p>
        )}
        <div className={shared.readyRow}>
          <Button variant="primary" icon="message-check" onClick={request} disabled={short || (dailyLimit != null && usedToday >= dailyLimit)}>
            Feedback con IA
          </Button>
          {dailyLimit != null && (
            <span className={shared.usage}>
              Hoy: <b className="num">{usedToday}</b> de {dailyLimit}
            </span>
          )}
        </div>
      </div>
    );
  }

  const info = error ? speakingErrorInfo(error.code, error.details, error.message) : null;
  return (
    <section className={shared.panel} aria-labelledby="speaking-feedback-title">
      <h2 id="speaking-feedback-title" className="t-h3">
        <Icon name="message-check" size={22} /> Feedback con IA
      </h2>
      {info && !running && (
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
      {latest && <SpeakingFeedbackResult record={latest} />}
      {older.length > 0 && (
        <div className={styles.older}>
          <h3 className="t-h4">Feedback anterior</h3>
          {older.map((record) => (
            <details key={record.id} className={styles.olderItem}>
              <summary>
                {formatShortDate(dayKey(new Date(record.createdAt)))} · {plural(record.recordingIds.length, 'toma', 'tomas')}
              </summary>
              <SpeakingFeedbackResult record={record} />
            </details>
          ))}
        </div>
      )}
    </section>
  );
}
