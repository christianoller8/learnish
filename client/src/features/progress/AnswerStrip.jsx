import { memo, useCallback, useId, useMemo, useRef, useState } from 'react';
import { Button } from '../../design/ui/Button.jsx';
import { EmptyState } from '../../design/ui/Feedback.jsx';
import { ComponentChip } from '../../design/ui/Tags.jsx';
import { cx } from '../../lib/utils/cx.js';
import { formatPercent } from '../../lib/utils/format.js';
import { plural } from '../../lib/utils/plural.js';
import { answerStripBars, answerStripTooltip } from './charts.js';
import styles from './AnswerStrip.module.css';

export const STRIP_COMPONENTS = ['reading', 'use-of-english', 'listening'];

/** One stripe; memoised so a hover only re-renders the two stripes whose state changes. */
const Stripe = memo(function Stripe({ bar, index, on, onEnter }) {
  return (
    <span className={cx(styles.cell, on && styles.cellOn)} onMouseEnter={(e) => onEnter(index, e.currentTarget)}>
      <i className={cx(styles.bar, styles[bar.kind])} style={{ height: bar.height }} />
    </span>
  );
});

/**
 * One stripe per first-attempt answer of the objective components, oldest first. A correct answer is a tall
 * ink stripe (18 px), a miss or a partial one is short and red (12 px): the height says it without the colour.
 * Hover or the arrow keys show which question each stripe is; the table has the same data.
 * @param {{ items: import('../../lib/api/types.js').AnswerStripItem[], component: string|null, onComponent: (id: string|null) => void }} props
 */
export function AnswerStrip({ items, component, onComponent }) {
  const bars = useMemo(() => answerStripBars(items), [items]);
  const correct = bars.filter((b) => b.kind === 'correct').length;
  const [active, setActive] = useState(null);
  const [tip, setTip] = useState(null);
  const [announce, setAnnounce] = useState(false); // the live region speaks on keyboard navigation only, not on every hover
  const [table, setTable] = useState(false);
  const stripRef = useRef(null);
  const pointerRef = useRef(false); // a pointer press focuses the strip: that is not keyboard navigation
  const tableId = useId();
  const tooltip = active != null && bars[active] ? answerStripTooltip(bars[active].item) : '';

  const show = useCallback((index, el) => {
    setActive(index);
    setTip(el ? { left: el.offsetLeft + el.offsetWidth / 2, top: el.offsetTop } : null);
  }, []);
  const hover = useCallback(
    (index, el) => {
      setAnnounce(false);
      show(index, el);
    },
    [show],
  );
  const keyboardShow = (index, el) => {
    setAnnounce(true);
    show(index, el);
  };
  const onKeyDown = (event) => {
    if (!bars.length) return;
    const last = bars.length - 1;
    const next = {
      ArrowRight: Math.min(last, (active ?? -1) + 1),
      ArrowLeft: Math.max(0, (active ?? bars.length) - 1),
      Home: 0,
      End: last,
    }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    keyboardShow(next, stripRef.current?.children[next]);
  };

  return (
    <div className={styles.wrap}>
      <div className={styles.filters} role="group" aria-label="Componente de la tira">
        <button type="button" className={cx(styles.all, component == null && styles.allOn)} aria-pressed={component == null} onClick={() => onComponent(null)}>
          Todos
        </button>
        {STRIP_COMPONENTS.map((id) => (
          <ComponentChip key={id} component={id} selected={component === id} onClick={() => onComponent(component === id ? null : id)} />
        ))}
      </div>

      {bars.length === 0 ? (
        <EmptyState icon="chart" title="Aún no hay respuestas" text="Cada pregunta que respondas por primera vez dejará una raya aquí." />
      ) : (
        <>
          <p className={styles.sum}>
            <b className="t-num">{plural(bars.length, 'respuesta', 'respuestas')}</b>
            <span>
              {formatPercent((correct / bars.length) * 100)} correctas · rayas altas, aciertos; rayas bajas y rojas, fallos o parciales
            </span>
          </p>
          <div className={styles.stage} onMouseLeave={() => show(null, null)}>
            {/* eslint-disable-next-line jsx-a11y/no-noninteractive-element-interactions -- one tab stop for hundreds of stripes; arrows move between them (the table has the same data) */}
            <div
              ref={stripRef}
              className={styles.strip}
              role="application"
              aria-roledescription="tira de respuestas"
              // eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- the strip is a keyboard-navigable chart
              tabIndex={0}
              aria-label={`Tira de ${plural(bars.length, 'respuesta', 'respuestas')} en primer intento. Usa las flechas para recorrerla.`}
              onKeyDown={onKeyDown}
              onPointerDown={() => {
                pointerRef.current = true;
              }}
              onFocus={() => {
                const byPointer = pointerRef.current;
                pointerRef.current = false;
                if (!byPointer && active == null) keyboardShow(bars.length - 1, stripRef.current?.lastElementChild);
              }}
              onBlur={() => {
                pointerRef.current = false;
                setAnnounce(false);
                show(null, null);
              }}
            >
              {bars.map((b, i) => (
                <Stripe key={b.id} bar={b} index={i} on={active === i} onEnter={hover} />
              ))}
            </div>
            <div className={cx(styles.tip, active != null && tip && styles.tipOn)} style={tip ? { left: tip.left, top: tip.top } : undefined} aria-hidden="true">
              {tooltip}
            </div>
          </div>
          <p className="sr-only" aria-live="polite">
            {announce ? tooltip : ''}
          </p>
          <div className={styles.foot}>
            <Button size="sm" variant="ghost" icon={table ? 'eye-off' : 'eye'} aria-expanded={table} aria-controls={tableId} onClick={() => setTable((v) => !v)}>
              {table ? 'Ocultar tabla' : 'Ver como tabla'}
            </Button>
          </div>
          {table ? (
            <div className={styles.tableWrap} id={tableId}>
              <table className={styles.table}>
                <caption className="sr-only">Últimas respuestas en primer intento</caption>
                <thead>
                  <tr>
                    <th scope="col">Respuesta</th>
                    <th scope="col">Resultado</th>
                  </tr>
                </thead>
                <tbody>
                  {[...bars].reverse().slice(0, 60).map((b) => (
                    <tr key={b.id}>
                      <th scope="row">{answerStripTooltip(b.item).replace(/\.\s\p{L}+\.$/u, '')}</th>
                      <td>{{ correct: 'Correcta', partial: 'Parcial', wrong: 'Incorrecta' }[b.kind]}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {bars.length > 60 ? <p className={styles.more}>Se muestran las 60 más recientes.</p> : null}
            </div>
          ) : null}
        </>
      )}
    </div>
  );
}
