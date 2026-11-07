import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { Link, useRoute } from 'wouter';
import { Banner, Button, EmptyState, Icon, Pill, Skeleton, Slot, Sticker } from '../../design/index.js';
import { useApi } from '../../lib/api/ApiProvider.jsx';
import { ApiError, errorMessage } from '../../lib/api/errors.js';
import { releaseForExam } from './examHold.js';
import { qk } from '../../lib/query/keys.js';
import { formatMinutes } from '../../lib/utils/format.js';
import { plural } from '../../lib/utils/plural.js';
import { useSkeletonGate } from '../../lib/utils/useSkeletonGate.js';
import { useAlbum } from '../practice/hooks.js';
import { ExplainButton } from '../practice/ExplainButton.jsx';
import { RichText } from '../practice/RichText.jsx';
import { typeLabel } from '../practice/taskMeta.js';
import { AssessmentForm } from '../speaking/AssessmentForm.jsx';
import { CambridgeScale } from './CambridgeScale.jsx';
import { useExam, useExamReport } from './hooks.js';
import { paperLabel } from './logic.js';
import styles from './ExamReportPage.module.css';

const RECENT_MS = 10 * 60_000;
const SETTLE_MS = 3200;

const GENRE_PART = { 'writing.p1': 'Part 1', 'writing.p2': 'Part 2' };

/** Exam sticker (ink variant) on its stage; while it is brand new the slot stays empty for the celebration to fill. */
function ExamSticker({ examId, scale }) {
  const album = useAlbum();
  const sticker = album.data?.pages.flatMap((p) => p.stickers).find((s) => s.taskId === examId);
  const [settled, setSettled] = useState(false);
  const [mountedAt] = useState(() => Date.now());
  const fresh = sticker?.obtainedAt != null && mountedAt - sticker.obtainedAt < RECENT_MS;
  useEffect(() => {
    if (!fresh) return undefined;
    const timer = setTimeout(() => setSettled(true), SETTLE_MS);
    return () => clearTimeout(timer);
  }, [fresh]);
  if (!sticker) return null;
  const showSticker = sticker.obtainedAt != null && (!fresh || settled);
  return (
    <div className={styles.stage} data-sticker-stage>
      {showSticker ? (
        <Sticker variant="ink" size="m" number={sticker.number} title={sticker.title} big={scale ?? undefined} meta="Simulacro" />
      ) : (
        <Slot number={sticker.number} size="m" ariaLabel={`Cromo ${sticker.number}, ${sticker.obtainedAt != null ? 'se pega ahora' : 'por conseguir'}`} />
      )}
      <p className={styles.stageText}>Cromo {String(sticker.number).padStart(3, '0')} en la página Simulacros.</p>
    </div>
  );
}

/** Texts of this session waiting for a self-assessment, and the Speaking form. */
function Pending({ report, sessionId }) {
  const api = useApi();
  const queryClient = useQueryClient();
  const papers = report.session.papers;
  const writingPending = papers.find((p) => p.paper === 'writing')?.result?.status === 'awaiting_self_assessment';
  const speakingPending = papers.find((p) => p.paper === 'speaking')?.result?.status === 'awaiting_self_assessment';
  const submissions = useQuery({
    queryKey: [...qk.writing.submissions(null), 'exam', sessionId],
    queryFn: ({ signal }) => api.listWritingSubmissions(undefined, { signal }),
    enabled: writingPending,
  });
  if (!writingPending && !speakingPending) return null;
  const mine = (submissions.data?.items ?? []).filter((s) => s.examSessionId === sessionId && s.status === 'submitted');

  return (
    <section className={styles.pending} aria-labelledby="pending-title">
      <h2 id="pending-title" className="t-h3">
        Te falta autoevaluar
      </h2>
      <p className={styles.lead}>Writing y Speaking los puntúas tú: sin ellos la nota global es solo parcial.</p>
      {writingPending && (
        <div className={styles.block}>
          <h3 className="t-h4">Writing</h3>
          {submissions.isPending ? (
            <Skeleton height={44} />
          ) : mine.length === 0 ? (
            <p className={styles.note}>No encuentro tus textos del simulacro.</p>
          ) : (
            <ul className={styles.links}>
              {mine.map((s) => (
                <li key={s.id}>
                  <Link href={`/writing/submission/${s.id}`} className={styles.linkRow}>
                    <span lang="en">{s.genre === 'essay' ? 'Part 1 · Essay' : `Part 2 · ${s.genre}`}</span>
                    {s.selfTotal != null ? <Pill kind="done">{s.selfTotal} de 20</Pill> : <Pill kind="progress">Por autoevaluar</Pill>}
                    <Icon name="chevron-right" size={20} />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
      {speakingPending && (
        <div className={styles.block}>
          <h3 className="t-h4">Speaking</h3>
          <AssessmentForm
            target={{ examSessionId: sessionId }}
            lead="Puntúa el conjunto de las cuatro partes, de 0 a 5 en cada criterio."
            onSaved={() => queryClient.invalidateQueries({ queryKey: qk.examSessions.all })}
            renderDone={() => <p className={styles.note}>Tu nota global se ha actualizado.</p>}
          />
        </div>
      )}
    </section>
  );
}

/** One wrong answer with the right one and the explanation. */
function WrongItem({ item }) {
  const given = item.response?.text ?? (typeof item.response?.choice === 'number' ? `opción ${'ABCDEFGH'[item.response.choice]}` : '—');
  const right = item.correctAnswer?.text ?? (typeof item.correctAnswer?.choice === 'number' ? `opción ${'ABCDEFGH'[item.correctAnswer.choice]}` : '');
  return (
    <li className={styles.wrongItem}>
      <details>
        <summary>
          <Icon name="x-circle" size={20} />
          <span className={styles.wrongTask} lang="en">
            {item.taskId} · {item.n}
          </span>
          <span className={styles.wrongMine} lang="en">
            {given || '—'}
          </span>
          <Icon name="arrow-right" size={16} />
          <b lang="en">{right}</b>
        </summary>
        <p className={styles.explain}>
          <RichText>{item.explanationEs}</RichText>
        </p>
        {item.evidence && (
          <p className={styles.evidence}>
            En el texto: <q lang="en">{item.evidence}</q>
          </p>
        )}
        {item.attemptId != null && <ExplainButton attemptId={item.attemptId} />}
      </details>
    </li>
  );
}

/** `/exams/session/:sessionId/report`: the final report of a mock exam. */
export default function ExamReportPage() {
  const [, route] = useRoute('/exams/session/:sessionId/report');
  const id = Number(route?.sessionId);
  const valid = Number.isInteger(id);
  const report = useExamReport(valid ? id : null);
  const exam = useExam(report.data?.session.examId);
  const showSkeleton = useSkeletonGate(report.isPending);
  const status = report.data?.session.status;

  // The report is where the celebrations held during the exam are played, grouped.
  // The hold is also released when the page closes, so a failed or slow report never leaves it held.
  useEffect(() => {
    if (status === 'completed') releaseForExam(id);
  }, [status, id]);
  useEffect(() => () => releaseForExam(id), [id]);

  if (report.isError) {
    const missing = report.error instanceof ApiError && report.error.status === 404;
    return (
      <div className={styles.root}>
        {missing ? (
          <EmptyState icon="search" title="No encuentro este informe" action={<Button href="/exams">Ir a Simulacros</Button>} />
        ) : (
          <Banner kind="error" title="No he podido cargar el informe" action={<Button size="sm" onClick={() => report.refetch()}>Reintentar</Button>}>
            {errorMessage(report.error)}
          </Banner>
        )}
      </div>
    );
  }
  if (!report.data) {
    return (
      <div className={styles.root} aria-busy="true">
        {showSkeleton && <Skeleton height={320} />}
      </div>
    );
  }

  const { session, components, overall, parts, wrong } = report.data;
  const duration = session.finishedAt && session.startedAt ? Math.round((session.finishedAt - session.startedAt) / 60_000) : null;
  const all = ['reading', 'use-of-english', 'writing', 'listening', 'speaking'].map((cid) => components.find((c) => c.id === cid) ?? { id: cid, raw: 0, max: 0, scale: null, label: { reading: 'Reading', 'use-of-english': 'Use of English', writing: 'Writing', listening: 'Listening', speaking: 'Speaking' }[cid] });

  return (
    <div className={styles.root}>
      <Link href="/exams" className={styles.back}>
        <Icon name="arrow-left" size={16} /> Simulacros
      </Link>
      <h1 className="t-h2">Informe del simulacro</h1>
      <p className={styles.meta}>
        {exam.data?.exam.title ?? session.examId}
        {duration != null && ` · ${formatMinutes(duration)} en total, descansos incluidos`}
        {session.status === 'abandoned' && ' · abandonado'}
      </p>

      <CambridgeScale overall={overall} components={all} />
      <ExamSticker examId={session.examId} scale={overall.scale} />
      <Pending report={report.data} sessionId={session.id} />

      <section aria-labelledby="comp-title" className={styles.section}>
        <h2 id="comp-title" className="t-h3">
          Por componente
        </h2>
        <table className={styles.table}>
          <thead>
            <tr>
              <th scope="col">Componente</th>
              <th scope="col">Escala estimada</th>
              <th scope="col">Bruta</th>
            </tr>
          </thead>
          <tbody>
            {all.map((c) => (
              <tr key={c.id}>
                <th scope="row" lang="en">
                  {c.label}
                </th>
                <td className="num">{c.scale != null ? c.scale : 'pendiente'}</td>
                <td className="num">{c.max > 0 ? `${c.raw} de ${c.max}` : '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      {parts.length > 0 && (
        <section aria-labelledby="parts-title" className={styles.section}>
          <h2 id="parts-title" className="t-h3">
            Por parte
          </h2>
          <table className={styles.table}>
            <thead>
              <tr>
                <th scope="col">Parte</th>
                <th scope="col">Aciertos</th>
              </tr>
            </thead>
            <tbody>
              {parts.map((p) => (
                <tr key={`${p.paper}-${p.part}-${p.type}`}>
                  <th scope="row" lang="en">
                    {paperLabel(p.paper)} · {typeLabel(p.type).part} · {typeLabel(p.type).name}
                  </th>
                  <td className="num">
                    {p.score} de {p.max}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}

      <section aria-labelledby="wrong-title" className={styles.section}>
        <h2 id="wrong-title" className="t-h3">
          {wrong.length === 0 ? 'Sin fallos en lo que se corrige solo' : plural(wrong.length, 'fallo', 'fallos')}
        </h2>
        {wrong.length > 0 && (
          <>
            <p className={styles.lead}>Cada fallo vuelve en tu repaso de errores en el momento justo.</p>
            <div className={styles.actions}>
              <Button variant="primary" icon="repeat" href="/review/errors/play?return=%2Fexams">
                Repasar fallos ({wrong.length})
              </Button>
            </div>
            <ul className={styles.wrong}>
              {wrong.map((item) => (
                <WrongItem key={item.questionId} item={item} />
              ))}
            </ul>
          </>
        )}
      </section>

      <div className={styles.actions}>
        <Button variant="secondary" href="/exams">
          Volver a Simulacros
        </Button>
      </div>
    </div>
  );
}
