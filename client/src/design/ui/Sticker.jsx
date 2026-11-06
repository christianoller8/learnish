import { forwardRef } from 'react';
import { Link } from 'wouter';
import { Icon, Shape } from '../icons/Icon.jsx';
import { faceVar, onFaceVar, skillMeta } from '../skills.js';
import { cx } from '../../lib/utils/cx.js';
import { formatStickerNumber } from '../../lib/utils/format.js';
import { Pill } from './Tags.jsx';
import styles from './Sticker.module.css';

/**
 * Sticker variants (ARCHITECTURE §0.2 / DESIGN.md §5.3):
 * `component` practice tasks (face = the component colour), `paper` mini-tests, `ink` mock exams,
 * `bronze|silver|gold|holo` badges (foil by tier), `gold-level` level-ups.
 * @typedef {'component'|'paper'|'ink'|'bronze'|'silver'|'gold'|'holo'|'gold-level'} StickerVariant
 */

export const FOIL_VARIANTS = ['bronze', 'silver', 'gold', 'holo'];
const TIER_PIPS = { bronze: 1, silver: 2, gold: 3 };

/**
 * Deterministic hand-stuck tilt derived from the number: -2deg..2deg (DESIGN.md §5.3).
 * @param {number} n
 */
export function stickerTilt(n) {
  return ((((n * 37) % 5) + 5) % 5) - 2;
}

function ariaFor({ number, title, meta, score, maxScore, variant, big }) {
  const bits = [`Cromo ${number ?? ''}`.trim()];
  if (meta) bits.push(meta);
  if (title) bits.push(title);
  if (score != null && maxScore != null) bits.push(`${score} de ${maxScore}`);
  else if (variant === 'ink' && big != null) bits.push(`nota ${big}`);
  return bits.join(', ');
}

/**
 * Printed sticker (cromo). Sizes: s 64x85 (no band), m 132x176, l 176x235.
 * Pass `onClick` or `href` to make it interactive (button or link). A sheen sweeps foil faces on hover;
 * set `sheen` to play it once programmatically (unlock, level-up). `isNew` adds the gold "Nuevo" pill.
 *
 * @typedef {object} StickerProps
 * @property {StickerVariant} [variant]  default "component"
 * @property {string} [component]  exam component id (face colour + shape) for `component` variant
 * @property {'s'|'m'|'l'} [size]  default "m"
 * @property {number} [number]  album number, shown as 001
 * @property {string} [title]  band title (task title; set `titleLang="en"` for exam English)
 * @property {'en'|'es'} [titleLang]
 * @property {string} [meta]  band second line ("Part 1, 88 %"); for badges the tier name
 * @property {number} [score]  best score; with `maxScore` renders "7/8"
 * @property {number} [maxScore]
 * @property {string|number} [big]  override of the big face figure (mock exam grade, level number)
 * @property {string} [emblem]  icon name for the badge medal
 * @property {string} [dataLine]  revealed on hover/focus instead of `meta` ("12 nov, 2 intentos")
 * @property {boolean} [isNew]
 * @property {boolean} [sheen]  play the foil sweep once
 * @property {number|false} [tilt]  degrees; default derived from `number`; `false` for lists and tables
 * @property {() => void} [onClick]
 * @property {string} [href]
 * @property {string} [ariaLabel]
 * @property {string} [className]
 */

/** @type {import('react').ForwardRefExoticComponent<StickerProps & import('react').RefAttributes<HTMLElement>>} */
export const Sticker = forwardRef(function Sticker(
  {
    variant = 'component',
    component,
    size = 'm',
    number,
    title,
    titleLang,
    meta,
    score,
    maxScore,
    big,
    emblem,
    dataLine,
    isNew,
    sheen,
    tilt,
    onClick,
    href,
    ariaLabel,
    className,
  },
  ref,
) {
  const foil = FOIL_VARIANTS.includes(variant);
  const tiltDeg = tilt === false ? 0 : (tilt ?? (number != null ? stickerTilt(number) : 0));
  const classes = cx(
    styles.sticker,
    styles[size],
    styles[`v_${variant}`],
    (foil || variant === 'gold-level') && styles.foil,
    sheen && styles.sheen,
    (onClick || href) && styles.interactive,
    className,
  );
  const style = { '--tilt': `${tiltDeg}deg` };
  if (variant === 'component') {
    style['--face'] = faceVar(component);
    style['--on-face'] = onFaceVar(component);
  }
  const label = ariaLabel ?? ariaFor({ number, title, meta, score, maxScore, variant, big });

  const hasScore = score != null && maxScore != null;
  const shape = variant === 'component' ? skillMeta(component).shape : null;
  const showBand = size !== 's';
  const pips = TIER_PIPS[variant];

  let faceBody;
  if (variant === 'paper') {
    faceBody = size === 's' ? <Icon name="book" size={24} /> : <span className={styles.word} lang="en">{title}</span>;
  } else if (variant === 'ink') {
    faceBody = <span className={styles.big}>{big ?? (hasScore ? score : '')}</span>;
  } else if (foil) {
    faceBody = (
      <span className={styles.medal}>
        <Icon name={emblem ?? 'star'} size={size === 's' ? 20 : 32} />
      </span>
    );
  } else if (variant === 'gold-level') {
    faceBody = (
      <span className={styles.level}>
        <span className={styles.levelKicker}>Nivel</span>
        <span className={styles.levelNumber}>{big ?? number}</span>
      </span>
    );
  } else if (hasScore) {
    faceBody = (
      <span className={styles.big}>
        {score}
        <small>/{maxScore}</small>
      </span>
    );
  } else if (size === 's' && shape) {
    faceBody = <Shape shape={shape} size="38%" className={styles.centerShape} />;
  } else {
    faceBody = null;
  }

  const content = (
    <>
      <span className={styles.face}>
        {number != null && variant !== 'gold-level' && <span className={styles.num}>{formatStickerNumber(number)}</span>}
        {variant === 'component' && size !== 's' && shape && <Shape shape={shape} size="78%" className={styles.emblem} />}
        {faceBody}
      </span>
      {showBand && (
        <span className={styles.band}>
          <span className={styles.stack}>
            {title && variant !== 'paper' && (
              <span className={styles.title} lang={titleLang === 'en' ? 'en' : undefined}>
                {title}
              </span>
            )}
            {variant === 'paper' && <span className={styles.title}>Mini-test</span>}
            <span className={cx(styles.meta, dataLine && styles.metaSwap)}>
              {pips ? (
                <span className={styles.pips} aria-hidden="true">
                  {[1, 2, 3].map((p) => (
                    <i key={p} className={p <= pips ? undefined : styles.off} />
                  ))}
                </span>
              ) : null}
              {variant === 'holo' ? 'Holo' : meta}
            </span>
            {dataLine && <span className={cx(styles.meta, styles.dataLine)}>{dataLine}</span>}
          </span>
        </span>
      )}
      {isNew && <Pill kind="new" className={styles.newPill}>Nuevo</Pill>}
    </>
  );

  if (href) {
    return (
      <Link href={href} ref={ref} className={classes} style={style} aria-label={label}>
        {content}
      </Link>
    );
  }
  if (onClick) {
    return (
      <button ref={ref} type="button" className={classes} style={style} onClick={onClick} aria-label={label}>
        {content}
      </button>
    );
  }
  return (
    <span ref={ref} className={classes} style={style} role="img" aria-label={label}>
      {content}
    </span>
  );
});

/**
 * Empty album slot: dashed outline with the number disc. Always reachable, never "locked".
 * For badges pass `name`, `emblem` (ghost) and `progress` ({ current, target }).
 *
 * @param {{ number?: number, size?: 's'|'m', name?: string, emblem?: string, progress?: { current: number, target: number }|null, criterion?: string, onClick?: () => void, href?: string, tilt?: number|false, ariaLabel?: string, className?: string, children?: import('react').ReactNode }} props
 */
export const Slot = forwardRef(function Slot(
  { number, size = 'm', name, emblem, progress, criterion, onClick, href, ariaLabel, className, children },
  ref,
) {
  const pct = progress && progress.target > 0 ? Math.min(1, progress.current / progress.target) : 0;
  const label =
    ariaLabel ??
    (name ? `Cromo ${number ?? ''}, ${name}${criterion ? `, ${criterion}` : ', por conseguir'}`.replace('Cromo ,', 'Cromo') : `Cromo ${number}, por conseguir`);
  const content = (
    <>
      {number != null && <span className={styles.num}>{formatStickerNumber(number)}</span>}
      {emblem && <Icon name={emblem} size={size === 's' ? 20 : 40} className={styles.ghost} />}
      {size !== 's' && name && <span className={styles.slotName}>{name}</span>}
      {size !== 's' && criterion && <span className={styles.slotCriterion}>{criterion}</span>}
      {size !== 's' && progress && (
        <>
          <span className={styles.slotBar} aria-hidden="true">
            <i style={{ width: `${pct * 100}%` }} />
          </span>
          <span className={styles.slotCount}>
            {progress.current} de {progress.target}
          </span>
        </>
      )}
      {children}
    </>
  );
  const classes = cx(styles.slot, styles[size], (onClick || href) && styles.interactive, className);
  // Celebrations look this attribute up to fly a won sticker into its slot.
  const dataAttrs = number != null ? { 'data-sticker-slot': number } : {};
  if (href) {
    return (
      <Link href={href} ref={ref} className={classes} aria-label={label} {...dataAttrs}>
        {content}
      </Link>
    );
  }
  if (onClick) {
    return (
      <button ref={ref} type="button" className={classes} onClick={onClick} aria-label={label} {...dataAttrs}>
        {content}
      </button>
    );
  }
  return (
    <span ref={ref} className={classes} role="img" aria-label={label} {...dataAttrs}>
      {content}
    </span>
  );
});
