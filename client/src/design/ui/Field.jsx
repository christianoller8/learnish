import { forwardRef, useId } from 'react';
import { Icon } from '../icons/Icon.jsx';
import { cx } from '../../lib/utils/cx.js';
import { nextSegmentIndex, tabStopIndex } from './segmented.js';
import styles from './Field.module.css';

/**
 * Label + control + hint/error. Pass the control as a render function to receive the ids and aria props:
 * `<Field label="Nombre" error={err}>{(p) => <input {...p} />}</Field>`. `TextField`/`Select` use it.
 * @param {{ label: string, hint?: string, error?: string, children: (props: { id: string, 'aria-describedby'?: string, 'aria-invalid'?: boolean }) => import('react').ReactNode, className?: string, hideLabel?: boolean }} props
 */
export function Field({ label, hint, error, children, className, hideLabel }) {
  const id = useId();
  const descId = `${id}-desc`;
  const describedBy = error || hint ? descId : undefined;
  return (
    <div className={cx(styles.field, className)}>
      <label htmlFor={id} className={cx(styles.label, hideLabel && 'sr-only')}>
        {label}
      </label>
      {children({ id, 'aria-describedby': describedBy, 'aria-invalid': error ? true : undefined })}
      {error ? (
        <p id={descId} className={styles.error} role="alert">
          <Icon name="alert" size={16} />
          {error}
        </p>
      ) : hint ? (
        <p id={descId} className={styles.hint}>
          {hint}
        </p>
      ) : null}
    </div>
  );
}

/**
 * Text input (44 px, 16 px text so iOS never zooms). `endAction` renders a button inside the field
 * (show/hide, Cambiar). Exam answer fields should set `spellCheck={false}` etc. themselves.
 * @type {import('react').ForwardRefExoticComponent<{ label: string, hint?: string, error?: string, endAction?: import('react').ReactNode, hideLabel?: boolean, fieldClassName?: string } & import('react').InputHTMLAttributes<HTMLInputElement> & import('react').RefAttributes<HTMLInputElement>>}
 */
export const TextField = forwardRef(function TextField({ label, hint, error, endAction, hideLabel, fieldClassName, className, ...rest }, ref) {
  return (
    <Field label={label} hint={hint} error={error} className={fieldClassName} hideLabel={hideLabel}>
      {(aria) => (
        <span className={cx(styles.inputWrap, endAction && styles.hasAction)}>
          <input ref={ref} className={cx(styles.input, className)} {...aria} {...rest} />
          {endAction ? <span className={styles.endAction}>{endAction}</span> : null}
        </span>
      )}
    </Field>
  );
});

/**
 * Native `<select>` styled as a field.
 * @type {import('react').ForwardRefExoticComponent<{ label: string, hint?: string, error?: string, fieldClassName?: string, children: import('react').ReactNode } & import('react').SelectHTMLAttributes<HTMLSelectElement> & import('react').RefAttributes<HTMLSelectElement>>}
 */
export const Select = forwardRef(function Select({ label, hint, error, fieldClassName, className, children, ...rest }, ref) {
  return (
    <Field label={label} hint={hint} error={error} className={fieldClassName}>
      {(aria) => (
        <span className={styles.inputWrap}>
          <select ref={ref} className={cx(styles.input, styles.select, className)} {...aria} {...rest}>
            {children}
          </select>
          <Icon name="chevron-down" size={20} className={styles.chevron} />
        </span>
      )}
    </Field>
  );
});

/**
 * Switch (`role="switch"`), 40 x 24. `label` is the accessible name (also rendered when `showLabel`).
 * @param {{ checked: boolean, onChange: (checked: boolean) => void, label: string, disabled?: boolean, id?: string, 'aria-describedby'?: string }} props
 */
export function Switch({ checked, onChange, label, disabled, ...rest }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      className={styles.switch}
      onClick={() => onChange(!checked)}
      {...rest}
    >
      <span className={styles.knob} />
    </button>
  );
}

/**
 * Segmented control (`role="radiogroup"`): 2-6 mutually exclusive options.
 * Arrow keys move the selection, Home and End go to the first and the last option. The group always has one tab
 * stop: the selected option, or the first one when the value matches nothing.
 * @param {{ label: string, value: string, onChange: (value: string) => void, options: { value: string, label: string, icon?: string, hint?: string }[], className?: string, size?: 'md'|'sm' }} props
 */
export function SegmentedControl({ label, value, onChange, options, className, size = 'md' }) {
  const selectedIndex = options.findIndex((o) => o.value === value);
  const tabStop = tabStopIndex(selectedIndex, options.length);
  const onKeyDown = (event) => {
    const next = nextSegmentIndex(event.key, selectedIndex, options.length);
    if (next >= 0) {
      event.preventDefault();
      onChange(options[next].value);
      const buttons = event.currentTarget.querySelectorAll('button');
      buttons[next]?.focus();
    }
  };
  return (
    // eslint-disable-next-line jsx-a11y/interactive-supports-focus -- the radios inside are the tab stops (roving tabindex)
    <div role="radiogroup" aria-label={label} className={cx(styles.seg, size === 'sm' && styles.segSm, className)} onKeyDown={onKeyDown}>
      {options.map((option, index) => {
        const selected = option.value === value;
        return (
          <button
            key={option.value}
            type="button"
            role="radio"
            aria-checked={selected}
            tabIndex={index === tabStop ? 0 : -1}
            title={option.hint}
            onClick={() => onChange(option.value)}
          >
            {option.icon ? <Icon name={option.icon} size={16} /> : null}
            {option.label}
          </button>
        );
      })}
    </div>
  );
}
