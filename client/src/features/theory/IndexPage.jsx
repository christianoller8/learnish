import { useState } from 'react';
import { Link } from 'wouter';
import { Shape } from '../../design/icons/Icon.jsx';
import { skillMeta, skillVar } from '../../design/skills.js';
import { Button } from '../../design/ui/Button.jsx';
import { Banner, EmptyState, Skeleton } from '../../design/ui/Feedback.jsx';
import { TextField } from '../../design/ui/Field.jsx';
import { Pill } from '../../design/ui/Tags.jsx';
import { errorMessage } from '../../lib/api/errors.js';
import { formatPercent } from '../../lib/utils/format.js';
import { useSkeletonGate } from '../../lib/utils/useSkeletonGate.js';
import { useTheoryList } from './queries.js';
import { filterTopics, groupTopics } from './richText.js';
import styles from './IndexPage.module.css';

// Guides explain a paper; the data does not carry the component, so the guide id says which shapes to draw.
const GUIDE_COMPONENTS = {
  'guide-reading-use-of-english': ['reading', 'use-of-english'],
  'guide-writing': ['writing'],
  'guide-listening': ['listening'],
  'guide-speaking': ['speaking'],
};

function Status({ topic }) {
  const mini = topic.miniTest;
  return (
    <span className={styles.status}>
      {mini ? (
        mini.passed ? (
          <Pill kind="done">Mini-test aprobado</Pill>
        ) : mini.bestRatio != null ? (
          <Pill kind="progress">Mini-test {formatPercent(mini.bestRatio * 100)}</Pill>
        ) : null
      ) : null}
      {topic.readAt ? <Pill kind="done">Leída</Pill> : <Pill kind="locked">Sin leer</Pill>}
    </span>
  );
}

function Row({ topic, index }) {
  const comps = GUIDE_COMPONENTS[topic.id];
  return (
    <li style={{ '--i': Math.min(index, 8) }} className={styles.item}>
      <Link href={`/theory/${topic.id}`} className={styles.row}>
        <span className={styles.main}>
          <span className={styles.title}>
            {comps?.map((c) => (
              <span key={c} style={{ color: skillVar(c) }} className={styles.shape} title={skillMeta(c).label}>
                <Shape shape={skillMeta(c).shape} size={14} />
              </span>
            ))}
            {topic.titleEs}
            <span className={styles.en} lang="en">
              {topic.title}
            </span>
          </span>
          <span className={styles.summary}>{topic.summaryEs}</span>
        </span>
        <Status topic={topic} />
      </Link>
    </li>
  );
}

function Group({ id, title, topics }) {
  if (!topics.length) return null;
  return (
    <section aria-labelledby={id} className={styles.group}>
      <h2 className="t-h3" id={id}>
        {title}
      </h2>
      <ul className={styles.list}>
        {topics.map((topic, i) => (
          <Row key={topic.id} topic={topic} index={i} />
        ))}
      </ul>
    </section>
  );
}

/** `/theory`: guides of the exam and grammar sheets, with read state, mini-test result and a text filter. */
export default function IndexPage() {
  const query = useTheoryList();
  const showSkeleton = useSkeletonGate(query.isPending);
  const [filter, setFilter] = useState('');
  const items = query.data?.items ?? [];
  const filtered = filterTopics(items, filter);
  const { guides, grammar } = groupTopics(filtered);
  const read = items.filter((t) => t.readAt).length;

  return (
    <div className={styles.page}>
      <header className={styles.head}>
        <div>
          <h1 className="t-h2">Teoría</h1>
          <p className={styles.lead}>
            {query.data ? `Has leído ${read} de ${items.length} fichas. Cada tema de gramática tiene un mini-test.` : 'Gramática B2 y guías de cada paper del examen.'}
          </p>
        </div>
        <TextField
          label="Filtrar fichas"
          type="search"
          value={filter}
          spellCheck={false}
          autoComplete="off"
          placeholder="Por ejemplo: pasiva"
          onChange={(event) => setFilter(event.target.value)}
          fieldClassName={styles.filter}
        />
      </header>

      {query.isError ? (
        <Banner
          kind="error"
          title="No he podido cargar la teoría"
          action={
            <Button size="sm" onClick={() => query.refetch()}>
              Reintentar
            </Button>
          }
        >
          {errorMessage(query.error)}
        </Banner>
      ) : !query.data ? (
        showSkeleton ? (
          <div className={styles.skeletons} aria-hidden="true">
            {[0, 1, 2, 3, 4].map((i) => (
              <Skeleton key={i} height={64} />
            ))}
          </div>
        ) : null
      ) : items.length === 0 ? (
        <EmptyState icon="book" title="Aún no hay fichas" text="El contenido de teoría no se ha cargado." />
      ) : filtered.length === 0 ? (
        <EmptyState icon="search" title={`Sin resultados para «${filter.trim()}»`} text="Prueba con un tema de gramática, como conditionals o pasiva." />
      ) : (
        <>
          <Group id="guides-title" title="Guías del examen" topics={guides} />
          <Group id="grammar-title" title="Gramática B2" topics={grammar} />
        </>
      )}
      <p className="sr-only" aria-live="polite">
        {query.data ? `${filtered.length} fichas` : ''}
      </p>
    </div>
  );
}
