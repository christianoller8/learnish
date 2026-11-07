import { useEffect, useRef } from 'react';
import { Link, useParams } from 'wouter';
import { Icon } from '../../design/icons/Icon.jsx';
import { Button } from '../../design/ui/Button.jsx';
import { Banner, Skeleton } from '../../design/ui/Feedback.jsx';
import { Slot, Sticker } from '../../design/ui/Sticker.jsx';
import { Pill } from '../../design/ui/Tags.jsx';
import { useApi } from '../../lib/api/ApiProvider.jsx';
import { errorMessage } from '../../lib/api/errors.js';
import { qk } from '../../lib/query/keys.js';
import { useRewardingMutation } from '../../lib/query/useRewardingMutation.js';
import { formatPercent } from '../../lib/utils/format.js';
import { useSkeletonGate } from '../../lib/utils/useSkeletonGate.js';
import { useSpeech } from '../../lib/speech/index.js';
import { useAlbum } from '../achievements/queries.js';
import { stickerProps } from '../achievements/albumUtils.js';
import { SpeakButton } from '../flashcards/SpeakButton.jsx';
import { Rich } from './Rich.jsx';
import { useTheoryTopic } from './queries.js';
import { examRelevanceLabel, plainRich } from './richText.js';
import styles from './TopicPage.module.css';

function Table({ table }) {
  return (
    // eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- a horizontally scrollable region must be reachable by keyboard
    <div className={styles.tableWrap} tabIndex={0} role="region" aria-label="Tabla">
      <table className={styles.table} lang="en">
        <thead>
          <tr>
            {table.columns.map((c) => (
              <th key={c} scope="col">
                {c}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {table.rows.map((row, i) => (
            <tr key={i}>
              {row.map((cell, j) => (
                <td key={j}>
                  <Rich text={cell} />
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Section({ section, index, speech }) {
  return (
    <section className={styles.section} id={`section-${index}`} aria-labelledby={`section-title-${index}`}>
      <h2 className="t-h3" id={`section-title-${index}`}>
        {section.headingEs ?? section.heading}
        {section.headingEs ? (
          <span className={styles.enHeading} lang="en">
            {section.heading}
          </span>
        ) : null}
      </h2>
      {section.paragraphsEs.map((p, i) => (
        <Rich key={i} as="p" className={styles.para} text={p} />
      ))}
      {section.bullets?.length ? (
        <ul className={styles.bullets}>
          {section.bullets.map((b, i) => (
            <li key={i}>
              <Rich text={b} />
            </li>
          ))}
        </ul>
      ) : null}
      {section.table ? <Table table={section.table} /> : null}
      {section.examples?.length ? (
        <ul className={styles.examples} aria-label="Ejemplos">
          {section.examples.map((ex, i) => (
            <li key={i}>
              <Rich as="p" className="t-en-example" lang="en" text={ex.en} />
              <p className={styles.es}>{ex.es}</p>
              <SpeakButton speech={speech} text={plainRich(ex.en)} label="Escuchar el ejemplo" className={styles.speak} />
              {ex.note ? <p className={styles.note}>{ex.note}</p> : null}
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  );
}

/** `/theory/:topicId`: article layout (8 + 4) with sections, typical mistakes, tips and the mini-test. */
export default function TopicPage() {
  const { topicId } = useParams();
  const api = useApi();
  const query = useTheoryTopic(topicId);
  const album = useAlbum();
  const showSkeleton = useSkeletonGate(query.isPending);
  const speech = useSpeech();
  const sentinel = useRef(null);
  const asked = useRef(false);

  const markRead = useRewardingMutation(() => api.markTheoryRead(topicId), { extraInvalidate: [qk.theory.all] });
  const topic = query.data?.topic;
  const readAt = query.data?.readAt;
  const miniTest = query.data?.miniTest;

  // Reaching the end of the sheet marks it as read (once).
  useEffect(() => {
    if (!topic || readAt || asked.current || typeof IntersectionObserver === 'undefined') return undefined;
    const node = sentinel.current;
    if (!node) return undefined;
    const observer = new IntersectionObserver((entries) => {
      if (entries.some((e) => e.isIntersecting) && !asked.current) {
        asked.current = true;
        markRead.mutate();
      }
    });
    observer.observe(node);
    return () => observer.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- markRead.mutate is stable enough; observe once per topic
  }, [topic, readAt]);

  const found = (() => {
    if (!miniTest || !album.data) return null;
    for (const page of album.data.pages) {
      const sticker = page.stickers.find((s) => s.taskId === miniTest.taskId);
      if (sticker) return { page, sticker };
    }
    return null;
  })();

  const jump = (index) => {
    const node = document.getElementById(`section-${index}`);
    node?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  if (query.isError) {
    return (
      <div className={styles.page}>
        <Banner
          kind="error"
          title="No he podido abrir la ficha"
          action={
            <Button size="sm" onClick={() => query.refetch()}>
              Reintentar
            </Button>
          }
        >
          {errorMessage(query.error)}
        </Banner>
        <Button variant="ghost" href="/theory" icon="arrow-left">
          Volver a Teoría
        </Button>
      </div>
    );
  }
  if (!topic) {
    return (
      <div className={styles.page} aria-busy="true">
        {showSkeleton ? (
          <div className={styles.skeleton} aria-hidden="true">
            <Skeleton height={44} width="50%" />
            <Skeleton height={20} width="30%" />
            <Skeleton height={140} />
            <Skeleton height={140} />
          </div>
        ) : null}
      </div>
    );
  }

  return (
    <div className={styles.page}>
      <div className={styles.layout}>
        <article className={styles.article} aria-labelledby="topic-title">
          <nav aria-label="Migas" className={styles.crumbs}>
            <Link href="/theory">Teoría</Link>
          </nav>
          <h1 className="t-h2" id="topic-title">
            {topic.titleEs}
          </h1>
          <p className={styles.enTitle} lang="en">
            {topic.title}
          </p>
          <p className={styles.summary}>{topic.summaryEs}</p>

          {topic.sections.map((section, i) => (
            <Section key={i} section={section} index={i} speech={speech} />
          ))}

          {topic.commonMistakes?.length ? (
            <section className={styles.section} aria-labelledby="mistakes-title">
              <h2 className="t-h3" id="mistakes-title">
                Errores típicos
              </h2>
              <ul className={styles.mistakes}>
                {topic.commonMistakes.map((m, i) => (
                  <li key={i} className={styles.mistake}>
                    <p className={styles.wrong} lang="en">
                      <Icon name="x" size={16} />
                      <s>{m.wrong}</s>
                    </p>
                    <p className={styles.right} lang="en">
                      <Icon name="check" size={16} />
                      {m.right}
                    </p>
                    <p className={styles.why}>{m.whyEs}</p>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}

          {topic.examTipsEs?.length ? (
            <section className={styles.section} aria-labelledby="tips-title">
              <h2 className="t-h3" id="tips-title">
                Para el examen
              </h2>
              <ul className={styles.bullets}>
                {topic.examTipsEs.map((tip, i) => (
                  <li key={i}>
                    <Rich text={tip} />
                  </li>
                ))}
              </ul>
              {topic.examRelevance?.length ? (
                <p className={styles.chips}>
                  <span>Aparece en:</span>
                  {topic.examRelevance.map((type) => (
                    <span key={type} className={styles.chip}>
                      {examRelevanceLabel(type)}
                    </span>
                  ))}
                </p>
              ) : null}
            </section>
          ) : null}

          <div ref={sentinel} className={styles.sentinel} aria-hidden="true" />
        </article>

        <aside className={styles.side} aria-label="Esta ficha">
          <div className={styles.sideCard}>
            <h2 className="t-h4">En esta ficha</h2>
            <ul className={styles.toc}>
              {topic.sections.map((s, i) => (
                <li key={i}>
                  <button type="button" onClick={() => jump(i)}>
                    {s.headingEs ?? s.heading}
                  </button>
                </li>
              ))}
              {topic.commonMistakes?.length ? (
                <li>
                  <button type="button" onClick={() => document.getElementById('mistakes-title')?.scrollIntoView({ behavior: 'smooth' })}>
                    Errores típicos
                  </button>
                </li>
              ) : null}
            </ul>

            <div className={styles.read} aria-live="polite">
              {readAt ? (
                <Pill kind="done">Leída</Pill>
              ) : (
                <Button variant="secondary" icon="check" loading={markRead.isPending} onClick={() => markRead.mutate()}>
                  Marcar como leída
                </Button>
              )}
              {markRead.isError ? <span className={styles.err}>{errorMessage(markRead.error)}</span> : null}
            </div>

            {miniTest ? (
              <div className={styles.mini}>
                <div className={styles.miniSticker}>
                  {found && found.sticker.obtainedAt != null ? (
                    <Sticker size="s" {...stickerProps(found.sticker, found.page)} href="/achievements?page=drill" />
                  ) : found ? (
                    <Slot size="s" number={found.sticker.number} href="/achievements?page=drill" />
                  ) : null}
                  <div>
                    <p className={styles.miniTitle}>Mini-test</p>
                    <p className={styles.miniMeta}>
                      {miniTest.passed ? 'Aprobado' : miniTest.bestRatio != null ? `Mejor nota ${formatPercent(miniTest.bestRatio * 100)}` : `${miniTest.questionCount} preguntas`}
                    </p>
                  </div>
                </div>
                <Button
                  variant="primary"
                  icon="play"
                  block
                  href={`/practice/task/${miniTest.taskId}?mode=minitest&return=${encodeURIComponent(`/theory/${topic.id}`)}`}
                >
                  Hacer el mini-test ({miniTest.questionCount})
                </Button>
              </div>
            ) : null}
          </div>
        </aside>
      </div>
    </div>
  );
}
