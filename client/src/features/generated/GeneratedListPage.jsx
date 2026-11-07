import { useState } from 'react';
import { Icon } from '../../design/icons/Icon.jsx';
import { Button } from '../../design/ui/Button.jsx';
import { Card } from '../../design/ui/Card.jsx';
import { ConfirmDialog } from '../../design/ui/Dialog.jsx';
import { Banner, EmptyState, Skeleton } from '../../design/ui/Feedback.jsx';
import { Select, SegmentedControl } from '../../design/ui/Field.jsx';
import { ComponentChip, Pill } from '../../design/ui/Tags.jsx';
import { errorMessage } from '../../lib/api/errors.js';
import { dayKey, formatShortDate } from '../../lib/utils/dates.js';
import { useSkeletonGate } from '../../lib/utils/useSkeletonGate.js';
import { DIFFICULTIES, GENERATION_TYPES, bestScoreText, costLine, statusPill, typeInfo, usageLeft } from './generatedUtils.js';
import { useDeleteGenerated, useGeneratedList, useUpdateGenerated } from './queries.js';
import styles from './GeneratedListPage.module.css';

const STATUS_OPTIONS = [
  { value: 'all', label: 'Todos' },
  { value: 'active', label: 'Sin revisar' },
  { value: 'flagged', label: 'Marcados' },
];

const difficultyLabel = (value) => DIFFICULTIES.find((d) => d.value === value)?.label ?? String(value);
const dateOf = (ms) => formatShortDate(dayKey(new Date(ms))).replace(/^\p{L}+,\s/u, '');

function Row({ task, index, onFlag, onDelete, busy }) {
  const type = typeInfo(task.type);
  const pill = statusPill(task.status);
  const flagged = task.status === 'flagged';
  return (
    <li className={styles.row} style={{ '--i': index }}>
      <Card variant="outline" as="article" className={styles.card} aria-labelledby={`gen-${task.id}`}>
        <div className={styles.top}>
          <ComponentChip component={type.component} label={type.label} />
          <Pill kind={pill.kind}>{pill.label}</Pill>
        </div>
        <h2 className={styles.title} id={`gen-${task.id}`} lang="en">
          {task.title}
        </h2>
        <p className={styles.meta}>
          <span>{difficultyLabel(task.difficulty)}</span>
          <span>{dateOf(task.createdAt)}</span>
          {task.topic ? <span>Tema: {task.topic}</span> : null}
          <span>{bestScoreText(task.progress)}</span>
        </p>
        {flagged && task.flagNote ? <p className={styles.note}>Tu nota: {task.flagNote}</p> : null}
        {task.warnings.length ? (
          <details className={styles.warnings}>
            <summary>
              {task.warnings.length === 1 ? '1 aviso del validador' : `${task.warnings.length} avisos del validador`}
            </summary>
            <ul>
              {task.warnings.map((w, i) => (
                <li key={i}>{w}</li>
              ))}
            </ul>
          </details>
        ) : null}
        <div className={styles.actions}>
          <Button variant="primary" size="sm" icon="play" href={`/practice/task/${task.id}`}>
            Jugar
            <span className="sr-only"> {task.title}</span>
          </Button>
          <Button variant="secondary" size="sm" icon="flag" disabled={busy} onClick={() => onFlag(task)}>
            {flagged ? 'Desmarcar' : 'Marcar'}
            <span className="sr-only"> {task.title}</span>
          </Button>
          <Button variant="ghost" size="sm" icon="trash" disabled={busy} onClick={() => onDelete(task)}>
            Borrar
            <span className="sr-only"> {task.title}</span>
          </Button>
        </div>
      </Card>
    </li>
  );
}

/** `/practice/generated`: the exercises Claude wrote for you, with their state and a way to flag or delete them. */
export default function GeneratedListPage() {
  const [status, setStatus] = useState('all');
  const [type, setType] = useState('');
  const filters = { ...(status !== 'all' ? { status } : {}), ...(type ? { type } : {}) };
  const query = useGeneratedList(filters);
  const showSkeleton = useSkeletonGate(query.isPending);
  const update = useUpdateGenerated();
  const remove = useDeleteGenerated();
  const [toDelete, setToDelete] = useState(null);

  const items = query.data?.items ?? [];
  const usage = query.data?.usage;
  const filtered = status !== 'all' || type !== '';
  const left = usageLeft(usage);

  return (
    <div className={styles.page}>
      <header className={styles.head}>
        <div>
          <h1 className="t-h2">Ejercicios generados por IA</h1>
          <p className={styles.lead}>Ejercicios originales que Claude escribe para ti. Los revisa un validador, pero no una persona: si algo no cuadra, márcalo.</p>
        </div>
        <Button variant="primary" icon="sparkles" href="/practice/generated/new" disabled={left === 0}>
          Generar un ejercicio
        </Button>
      </header>
      <p className={styles.rules}>
        <Icon name="info" size={16} />
        <span>No dan cromo ni cuentan para tus estadísticas. Sí dan XP de repaso y mantienen tu racha.</span>
      </p>
      {usage ? <p className={styles.usage}>{costLine(usage)}</p> : null}

      <div className={styles.filters}>
        <SegmentedControl label="Estado" value={status} onChange={setStatus} options={STATUS_OPTIONS} />
        <Select label="Parte" fieldClassName={styles.typeField} value={type} onChange={(e) => setType(e.target.value)}>
          <option value="">Todas las partes</option>
          {GENERATION_TYPES.map((t) => (
            <option key={t.value} value={t.value}>
              {t.label}
            </option>
          ))}
        </Select>
      </div>

      {query.isError ? (
        <Banner
          kind="error"
          title="No he podido cargar tus ejercicios"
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
            {[0, 1, 2].map((i) => (
              <Skeleton key={i} height={132} />
            ))}
          </div>
        ) : null
      ) : items.length === 0 ? (
        filtered ? (
          <EmptyState icon="filter" title="Ningún ejercicio coincide" text="Prueba con otro estado u otra parte." />
        ) : (
          <EmptyState
            icon="sparkles"
            title="Aún no has generado ejercicios"
            text="Elige una parte y una dificultad, y Claude escribe un ejercicio nuevo para ti."
            action={
              <Button variant="primary" href="/practice/generated/new">
                Generar el primero
              </Button>
            }
          />
        )
      ) : (
        <ul className={styles.list} aria-label="Ejercicios generados">
          {items.map((task, i) => (
            <Row
              key={task.id}
              task={task}
              index={i}
              busy={update.isPending || remove.isPending}
              onFlag={(t) => update.mutate({ id: t.id, status: t.status === 'flagged' ? 'active' : 'flagged' })}
              onDelete={setToDelete}
            />
          ))}
        </ul>
      )}

      {update.isError ? (
        <Banner kind="error" title="No se ha podido actualizar el ejercicio">
          {errorMessage(update.error)}
        </Banner>
      ) : null}
      {remove.isError ? (
        <Banner kind="error" title="No se ha podido borrar el ejercicio">
          {errorMessage(remove.error)}
        </Banner>
      ) : null}

      <ConfirmDialog
        open={toDelete != null}
        title="¿Borrar este ejercicio?"
        text={toDelete ? `«${toDelete.title}» desaparece de tu lista. Tus respuestas y tu XP se conservan en el historial.` : undefined}
        confirmLabel="Borrar ejercicio"
        danger
        loading={remove.isPending}
        onCancel={() => setToDelete(null)}
        onConfirm={() => remove.mutate(toDelete.id, { onSettled: () => setToDelete(null) })}
      />
    </div>
  );
}
