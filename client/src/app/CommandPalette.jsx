import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Icon } from '../design/icons/Icon.jsx';
import { ComponentChip, Disc, Kbd } from '../design/ui/Tags.jsx';
import { Skeleton } from '../design/ui/Feedback.jsx';
import { useApi } from '../lib/api/ApiProvider.jsx';
import { qk } from '../lib/query/keys.js';
import { buildHref, navigate } from '../lib/router/hashLocation.js';
import { correctionNotice, filterGoTo, findSticker, flattenGroups, parseStickerQuery, routeForSticker, splitHighlights } from '../lib/search/search.js';
import { cx } from '../lib/utils/cx.js';
import { formatStickerNumber } from '../lib/utils/format.js';
import { useDebouncedValue } from '../lib/utils/useDebouncedValue.js';
import { useSkeletonGate } from '../lib/utils/useSkeletonGate.js';
import { usePalette } from './palette.js';
import styles from './CommandPalette.module.css';

const LIMIT = 8;
const KIND_ICON = { theory: 'book', task: 'pencil', vocab: 'cards' };

/** Renders ⟦marked⟧ server snippets without touching HTML. */
export function Highlighted({ text }) {
  return splitHighlights(text ?? '').map((part, i) =>
    part.mark ? (
      <mark key={i} className={styles.hl}>
        {part.text}
      </mark>
    ) : (
      <span key={i}>{part.text}</span>
    ),
  );
}

/**
 * Command palette (Ctrl+K, `/` or the top bar button). A modal `combobox` + `listbox`: the query
 * searches theory, tasks and vocabulary through `GET /api/search` (150 ms debounce), "Ir a" commands are
 * filtered on the client, and `#052` jumps to sticker 052. Arrow keys move, Intro opens, Esc closes.
 * It opens and closes without animation (a keyboard-driven surface used all day). Mounted by `AppShell`.
 */
export function CommandPalette() {
  const { open, closePalette } = usePalette();
  return open ? <PaletteDialog onClose={closePalette} /> : null;
}

function PaletteDialog({ onClose }) {
  const api = useApi();
  const dialogRef = useRef(null);
  const listId = useId();
  const [input, setInput] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const query = useDebouncedValue(input.trim(), 150);
  const sticker = parseStickerQuery(input);
  const stickerQuery = parseStickerQuery(query);

  useLayoutEffect(() => {
    const dlg = dialogRef.current;
    dlg.showModal();
    return () => {
      if (dlg.open) dlg.close(); // returns focus to the trigger
    };
  }, []);

  const remote = useQuery({
    queryKey: qk.search(query, LIMIT),
    queryFn: ({ signal }) => api.search(query, { limit: LIMIT, signal }),
    enabled: query.length >= 2 && stickerQuery === null,
    placeholderData: keepPreviousData,
  });
  const album = useQuery({ queryKey: qk.album, queryFn: ({ signal }) => api.getAlbum({ signal }), enabled: stickerQuery !== null });

  const pending = (query.length >= 2 && stickerQuery === null && remote.isPending) || (input.trim() !== query && input.trim().length >= 2);
  const showSkeleton = useSkeletonGate(pending);

  const groups = useMemo(() => {
    const result = [];
    if (stickerQuery !== null) {
      const found = findSticker(album.data, stickerQuery);
      if (found) {
        result.push({
          key: 'sticker',
          label: 'Cromo',
          items: [{ id: `sticker-${found.number}`, title: `Cromo ${formatStickerNumber(found.number)}`, snippet: found.title ?? '', route: routeForSticker(found), kind: 'task', stickerNumber: found.number, component: found.component }],
        });
      }
    } else if (query.length >= 2 && remote.data && remote.data.query === query) {
      for (const group of remote.data.groups) {
        result.push({
          key: group.kind,
          label: group.labelEs,
          items: group.items.map((item) => ({ ...item, kind: group.kind, stickerNumber: item.meta?.stickerNumber, component: item.meta?.component })),
        });
      }
    }
    const goTo = filterGoTo(stickerQuery !== null ? '' : input);
    if (goTo.length > 0 && (stickerQuery === null)) result.push({ key: 'go', label: 'Ir a', items: goTo.map((g) => ({ id: g.id, title: g.label, route: g.route, kind: 'go', icon: g.icon })) });
    return result;
  }, [stickerQuery, album.data, query, remote.data, input]);

  const flat = useMemo(() => flattenGroups(groups), [groups]);
  const active = Math.min(activeIndex, Math.max(0, flat.length - 1));
  const total = remote.data?.query === query ? remote.data.total : 0;
  const notice = remote.data?.query === query && stickerQuery === null ? correctionNotice(input, remote.data.correctedQuery) : null;
  const hasQuery = input.trim().length >= 2;
  const noResults = hasQuery && !pending && flat.length === 0;

  useEffect(() => {
    document.getElementById(flat[active]?.optionId)?.scrollIntoView({ block: 'nearest' });
  }, [active, flat]);

  const go = (route) => {
    onClose();
    navigate(route);
  };
  const seeAll = () => go(buildHref('/search', { q: input.trim() }));

  const onKeyDown = (event) => {
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      setActiveIndex((i) => (flat.length ? (Math.min(i, flat.length - 1) + 1) % flat.length : 0));
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      setActiveIndex((i) => (flat.length ? (Math.min(i, flat.length - 1) - 1 + flat.length) % flat.length : 0));
    } else if (event.key === 'Enter') {
      event.preventDefault();
      if (flat[active]) go(flat[active].route);
      else if (hasQuery && stickerQuery === null) seeAll();
    }
  };

  return (
    // eslint-disable-next-line jsx-a11y/no-noninteractive-element-interactions -- backdrop click closes the modal
    <dialog
      ref={dialogRef}
      className={styles.dialog}
      aria-label="Buscar en Learnish"
      onClose={onClose}
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className={styles.palette}>
        <div className={styles.inputRow}>
          <Icon name="search" size={24} className={styles.searchIcon} />
          <input
            // eslint-disable-next-line jsx-a11y/no-autofocus -- the palette exists to type in it
            autoFocus
            className={styles.input}
            role="combobox"
            aria-expanded="true"
            aria-controls={listId}
            aria-activedescendant={flat[active]?.optionId}
            aria-autocomplete="list"
            aria-label="Buscar teoría, tareas y vocabulario"
            placeholder="Buscar teoría, tareas, vocabulario o #cromo"
            value={input}
            spellCheck={false}
            autoComplete="off"
            onChange={(event) => {
              setInput(event.target.value);
              setActiveIndex(0);
            }}
            onKeyDown={onKeyDown}
          />
          <Kbd>Esc</Kbd>
        </div>
        <div className={styles.list} id={listId} role="listbox" aria-label="Resultados">
          {showSkeleton && flat.length === 0 ? (
            <div className={styles.skeletons} aria-hidden="true">
              {[0, 1, 2].map((i) => (
                <Skeleton key={i} height={40} />
              ))}
            </div>
          ) : null}
          {notice ? (
            <p className={styles.notice} role="status">
              {notice}
            </p>
          ) : null}
          {flat.map((item, index) => {
            const header = index === 0 || flat[index - 1].group !== item.group ? groups.find((g) => g.key === item.group)?.label : null;
            const en = item.kind === 'task' || item.kind === 'vocab';
            return (
              <div key={item.optionId} role="presentation">
                {header ? (
                  <div className={styles.group} role="presentation">
                    {header}
                  </div>
                ) : null}
                <div
                  id={item.optionId}
                  role="option"
                  aria-selected={index === active}
                  tabIndex={-1}
                  className={cx(styles.item, index === active && styles.selected)}
                  onMouseMove={() => setActiveIndex(index)}
                  onClick={() => go(item.route)}
                  onKeyDown={(event) => event.key === 'Enter' && go(item.route)}
                >
                  <span className={styles.tile}>
                    {item.stickerNumber != null ? <Disc tone="outline">{formatStickerNumber(item.stickerNumber)}</Disc> : <Icon name={item.icon ?? KIND_ICON[item.kind] ?? 'search'} size={20} />}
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
                  {item.component ? <ComponentChip component={item.component} /> : null}
                </div>
              </div>
            );
          })}
          {noResults ? (
            <div className={styles.empty} role="status">
              <b>Sin resultados para «{input.trim()}»</b>
              <span>Prueba con un tema de gramática o un número de cromo, como #012.</span>
            </div>
          ) : null}
        </div>
        <div className={styles.foot}>
          {hasQuery && total > 0 ? (
            <button type="button" className={styles.seeAll} onClick={seeAll}>
              Ver todos los resultados ({total})
            </button>
          ) : null}
          <span>
            <Kbd>↑</Kbd>
            <Kbd>↓</Kbd> moverse
          </span>
          <span>
            <Kbd>Intro</Kbd> abrir
          </span>
          <span>
            <Kbd>Esc</Kbd> cerrar
          </span>
          {sticker === null ? null : <span className={styles.hint}>Cromo {formatStickerNumber(sticker)}</span>}
        </div>
      </div>
    </dialog>
  );
}
