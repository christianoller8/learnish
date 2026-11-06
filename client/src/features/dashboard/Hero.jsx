import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { Button } from '../../design/ui/Button.jsx';
import { Skeleton } from '../../design/ui/Feedback.jsx';
import { TextField } from '../../design/ui/Field.jsx';
import { skillMeta } from '../../design/skills.js';
import { useApi } from '../../lib/api/ApiProvider.jsx';
import { errorMessage } from '../../lib/api/errors.js';
import { qk } from '../../lib/query/keys.js';
import { addDays, formatLongDate, isValidDayKey } from '../../lib/utils/dates.js';
import { plural } from '../../lib/utils/plural.js';
import { useSkeletonGate } from '../../lib/utils/useSkeletonGate.js';
import { firstPending, planTotals } from '../plan/planUtils.js';
import { headline } from './dashboardUtils.js';
import styles from './Hero.module.css';

const capitalise = (text) => (text ? text.charAt(0).toUpperCase() + text.slice(1) : text);

/** Exam-date editor: validates "from tomorrow on", saves with PATCH /profile and refreshes the plan. */
function ExamDateEditor({ today, current, onClose, focusOnMount = false }) {
  const api = useApi();
  const queryClient = useQueryClient();
  const [value, setValue] = useState(current ?? '');
  const [error, setError] = useState('');
  const inputRef = useRef(null);
  useEffect(() => {
    if (focusOnMount) inputRef.current?.focus();
  }, [focusOnMount]);
  const save = useMutation({
    mutationFn: (examDate) => api.updateProfile({ examDate }),
    onSuccess: (profile) => {
      queryClient.setQueryData(qk.profile, profile);
      queryClient.invalidateQueries({ queryKey: qk.plan.all });
      onClose();
    },
  });

  const submit = (event) => {
    event.preventDefault();
    if (!isValidDayKey(value)) {
      setError('Elige una fecha válida.');
      return;
    }
    if (value <= today) {
      setError('Esa fecha ya ha pasado. Elige una a partir de mañana.');
      return;
    }
    setError('');
    save.mutate(value);
  };

  return (
    <form className={styles.editor} onSubmit={submit} noValidate>
      <TextField
        label="Fecha del examen"
        type="date"
        value={value}
        min={addDays(today, 1)}
        ref={inputRef}
        onChange={(event) => {
          setValue(event.target.value);
          setError('');
        }}
        error={error || (save.isError ? errorMessage(save.error) : undefined)}
        fieldClassName={styles.dateField}
      />
      <div className={styles.editorActions}>
        <Button type="submit" variant="primary" loading={save.isPending}>
          Guardar fecha
        </Button>
        {current ? (
          <Button variant="ghost" onClick={() => save.mutate(null)} disabled={save.isPending}>
            Quitar fecha
          </Button>
        ) : null}
        <Button variant="ghost" onClick={onClose}>
          Cancelar
        </Button>
      </div>
    </form>
  );
}

/**
 * Titular de Inicio: countdown, focus sentence, date line and the two main actions.
 * @param {{ profile?: any, plan?: any, errorsDue: number, loading: boolean }} props
 */
export function Hero({ profile, plan, errorsDue, loading }) {
  const [editing, setEditing] = useState(false);
  const [postponed, setPostponed] = useState(false);
  const showSkeleton = useSkeletonGate(loading);

  if (!profile || !plan) {
    return (
      <div className={styles.hero} aria-busy={loading || undefined}>
        {showSkeleton ? (
          <div className={styles.skeleton} aria-hidden="true">
            <Skeleton height={56} width="70%" />
            <Skeleton height={24} width="55%" />
            <Skeleton height={20} width="40%" />
            <Skeleton height={48} width={280} />
          </div>
        ) : (
          <h1 className="t-h1 sr-only">Inicio</h1>
        )}
      </div>
    );
  }

  const totals = planTotals(plan.items);
  const next = firstPending(plan.items);
  const focus = skillMeta(plan.focusComponent).label;
  const head = headline({
    phase: plan.phase,
    today: plan.date,
    examDate: profile.examDate,
    focusLabel: focus,
    minutes: totals.pendingMinutes || totals.minutes,
    firstTitle: next?.titleEs,
  });
  const askDate = (head.kind === 'no-date' && !postponed) || editing;

  return (
    <div className={styles.hero}>
      <h1 className="t-h1">{head.title}</h1>
      {head.kind === 'no-date' && postponed && !editing ? (
        <p className={styles.lead}>Sin fecha de examen, el plan no puede ajustarse a tu calendario.</p>
      ) : head.lead ? (
        <p className={styles.lead}>{head.lead}</p>
      ) : null}

      <p className={styles.meta}>
        <span>
          {capitalise(formatLongDate(plan.date))}.{profile.examDate && head.kind !== 'past' ? ` Examen el ${formatLongDate(profile.examDate, { year: true })}.` : ''}
        </span>
        {profile.examDate && !editing ? (
          <button type="button" className={styles.linkBtn} onClick={() => setEditing(true)}>
            Cambiar fecha
          </button>
        ) : null}
      </p>

      {askDate ? (
        <div className={styles.dateBox}>
          <ExamDateEditor today={plan.date} current={profile.examDate} onClose={() => (editing ? setEditing(false) : setPostponed(true))} focusOnMount={editing} />
          {head.kind === 'no-date' && !editing ? (
            <button type="button" className={styles.linkBtn} onClick={() => setPostponed(true)}>
              Lo decido más tarde
            </button>
          ) : null}
        </div>
      ) : null}

      {((head.kind === 'no-date' && postponed) || head.kind === 'past') && !editing ? (
        <button type="button" className={styles.linkBtn} onClick={() => setEditing(true)}>
          Elegir fecha
        </button>
      ) : null}

      <div className={styles.actions}>
        {next ? (
          <Button variant="primary" size="lg" icon="play" href={next.route}>
            Empezar el plan de hoy
          </Button>
        ) : (
          <Button variant="primary" size="lg" href="/plan">
            {totals.count > 0 ? 'Ver el plan de hoy' : 'Elegir qué practicar'}
          </Button>
        )}
        {errorsDue > 0 ? (
          <Button variant="secondary" size="lg" href="/review/errors/play?return=%2F">
            Repasar {plural(errorsDue, 'error', 'errores')}
          </Button>
        ) : null}
      </div>
    </div>
  );
}
