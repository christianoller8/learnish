import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { Link } from 'wouter';
import { Highlighted } from '../../app/CommandPalette.jsx';
import { Icon } from '../../design/icons/Icon.jsx';
import { Banner, EmptyState, Skeleton } from '../../design/ui/Feedback.jsx';
import { TextField } from '../../design/ui/Field.jsx';
import { ComponentChip, Disc } from '../../design/ui/Tags.jsx';
import { useApi } from '../../lib/api/ApiProvider.jsx';
import { errorMessage } from '../../lib/api/errors.js';
import { qk } from '../../lib/query/keys.js';
import { useQueryParams } from '../../lib/router/useQueryParams.js';
import { correctionNotice } from '../../lib/search/search.js';
import { formatStickerNumber } from '../../lib/utils/format.js';
import { plural } from '../../lib/utils/plural.js';
import { useDebouncedValue } from '../../lib/utils/useDebouncedValue.js';
import { useSkeletonGate } from '../../lib/utils/useSkeletonGate.js';
import styles from './SearchPage.module.css';

const LIMIT = 50;
const KIND_ICON = { theory: 'book', task: 'pencil', vocab: 'cards' };

/** `/search?q=`: the full results of the command palette, same groups, one page. */
export default function SearchPage() {
  const api = useApi();
  const [params, setParams] = useQueryParams();
  const q = params.get('q') ?? '';
  const [input, setInput] = useState(q);
  const debounced = useDebouncedValue(input.trim(), 250);

  // Keep the URL in sync with what is typed (replace, so Back leaves the page).
  useEffect(() => {
    if (debounced !== q) setParams({ q: debounced });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only react to the typed value
  }, [debounced]);

  const enabled = q.trim().length >= 2;
  const results = useQuery({
    queryKey: qk.search(q.trim(), LIMIT),
    queryFn: ({ signal }) => api.search(q.trim(), { limit: LIMIT, signal }),
    enabled,
    placeholderData: keepPreviousData,
  });
  const showSkeleton = useSkeletonGate(enabled && results.isPending);
  const data = results.data;

  return (
    <div className={styles.page}>
      <h1 className="t-h2">Buscar</h1>
      <TextField
        label="Buscar en teoría, tareas y vocabulario"
        type="search"
        value={input}
        spellCheck={false}
        autoComplete="off"
        placeholder="Por ejemplo: conditionals"
        onChange={(event) => setInput(event.target.value)}
        fieldClassName={styles.field}
      />

      <div aria-live="polite" className={styles.results}>
        {!enabled ? (
          <p className={styles.hint}>Escribe al menos 2 letras. Con #052 saltas directamente a un cromo desde la paleta (Ctrl K).</p>
        ) : results.isError ? (
          <Banner kind="error" title="No he podido buscar">
            {errorMessage(results.error)}
          </Banner>
        ) : showSkeleton ? (
          <div className={styles.skeletons} aria-hidden="true">
            {[0, 1, 2, 3].map((i) => (
              <Skeleton key={i} height={56} />
            ))}
          </div>
        ) : data && data.total === 0 ? (
          <EmptyState icon="search" title={`Sin resultados para «${q.trim()}»`} text="Prueba con un tema de gramática o un número de cromo, como #012." />
        ) : data ? (
          <>
            {correctionNotice(q, data.correctedQuery) ? (
              <p className={styles.notice} role="status">
                {correctionNotice(q, data.correctedQuery)}
              </p>
            ) : null}
            <p className={styles.count}>{plural(data.total, 'resultado', 'resultados')}</p>
            {data.groups.map((group) => (
              <section key={group.kind} className={styles.group} aria-label={group.labelEs}>
                <h2 className="t-h4">{group.labelEs}</h2>
                <ul className={styles.list}>
                  {group.items.map((item) => {
                    const en = group.kind === 'task' || group.kind === 'vocab';
                    return (
                      <li key={item.id}>
                        <Link href={item.route} className={styles.row}>
                          <span className={styles.tile}>
                            {item.meta?.stickerNumber != null ? <Disc tone="outline">{formatStickerNumber(item.meta.stickerNumber)}</Disc> : <Icon name={KIND_ICON[group.kind] ?? 'search'} size={20} />}
                          </span>
                          <span className={styles.text}>
                            <span className={styles.title} lang={en ? 'en' : undefined}>
                              <Highlighted text={item.title} />
                            </span>
                            {item.snippet ? (
                              <small lang={en ? 'en' : undefined}>
                                <Highlighted text={item.snippet} />
                              </small>
                            ) : null}
                          </span>
                          {item.meta?.component ? <ComponentChip component={item.meta.component} /> : null}
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              </section>
            ))}
          </>
        ) : null}
      </div>
    </div>
  );
}
