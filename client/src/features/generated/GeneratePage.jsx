import { useState } from 'react';
import { Link } from 'wouter';
import { Icon, Shape } from '../../design/icons/Icon.jsx';
import { Button } from '../../design/ui/Button.jsx';
import { Banner } from '../../design/ui/Feedback.jsx';
import { SegmentedControl, TextField } from '../../design/ui/Field.jsx';
import { skillMeta, skillVar } from '../../design/skills.js';
import { navigate } from '../../lib/router/hashLocation.js';
import { cx } from '../../lib/utils/cx.js';
import { DIFFICULTIES, GENERATION_TYPES, costLine, generationError, normalizeTopic, usageLeft } from './generatedUtils.js';
import { useGeneratedList, useGenerateTask } from './queries.js';
import styles from './GeneratePage.module.css';

const DIFFICULTY_OPTIONS = DIFFICULTIES.map((d) => ({ value: String(d.value), label: d.label }));

/** `/practice/generated/new`: choose a part, a difficulty and an optional topic, and wait for Claude to write it. */
export default function GeneratePage() {
  const [type, setType] = useState('rue.p2');
  const [difficulty, setDifficulty] = useState('2');
  const [topic, setTopic] = useState('');
  const [topicError, setTopicError] = useState('');
  const generate = useGenerateTask();
  const list = useGeneratedList();
  const usage = list.data?.usage;
  const exhausted = usageLeft(usage) === 0;
  const busy = generate.isPending;
  const failure = generate.isError ? generationError(generate.error) : null;

  const submit = (event) => {
    event.preventDefault();
    if (busy) return;
    const parsed = normalizeTopic(topic);
    if (!parsed.ok) {
      setTopicError(parsed.error);
      return;
    }
    setTopicError('');
    generate.mutate(
      { type, difficulty: Number(difficulty), ...(parsed.value ? { topic: parsed.value } : {}) },
      { onSuccess: ({ task }) => navigate(`/practice/task/${task.id}`) },
    );
  };

  return (
    <div className={styles.page}>
      <nav aria-label="Migas" className={styles.crumbs}>
        <Link href="/practice/generated">Ejercicios generados</Link>
      </nav>
      <h1 className="t-h2">Generar un ejercicio</h1>
      <p className={styles.lead}>Claude escribe un ejercicio original, el validador lo comprueba y queda marcado como «Generado por IA · sin revisar».</p>

      <form className={styles.form} onSubmit={submit} aria-busy={busy}>
        <fieldset className={styles.types} disabled={busy}>
          <legend className={styles.legend}>Parte del examen</legend>
          <div className={styles.cards} role="radiogroup" aria-label="Parte del examen">
            {GENERATION_TYPES.map((t) => {
              const meta = skillMeta(t.component);
              const selected = t.value === type;
              return (
                <label key={t.value} className={cx(styles.option, selected && styles.selected)}>
                  <input type="radio" name="type" value={t.value} checked={selected} onChange={() => setType(t.value)} className={styles.radio} />
                  <span className={styles.optionHead}>
                    <span style={{ color: skillVar(t.component) }} className={styles.shape}>
                      <Shape shape={meta.shape} size={14} />
                    </span>
                    <b>{t.label}</b>
                    <Icon name="check-circle" size={20} className={styles.tick} />
                  </span>
                  <span className={styles.hint}>{t.hint}</span>
                </label>
              );
            })}
          </div>
        </fieldset>

        <div className={styles.row}>
          <div>
            <p className={styles.legend} id="difficulty-label">
              Dificultad
            </p>
            <SegmentedControl label="Dificultad" value={difficulty} onChange={setDifficulty} options={DIFFICULTY_OPTIONS} />
          </div>
          <TextField
            label="Tema (opcional)"
            fieldClassName={styles.topic}
            value={topic}
            maxLength={80}
            disabled={busy}
            placeholder="Por ejemplo, viajes en tren"
            hint={`${topic.trim().length} de 60 caracteres`}
            error={topicError || undefined}
            onChange={(e) => {
              setTopic(e.target.value);
              if (topicError) setTopicError('');
            }}
          />
        </div>

        {busy ? (
          <div className={styles.waiting} role="status">
            <span className={styles.pen} aria-hidden="true">
              <Icon name="pen-line" size={24} />
            </span>
            <div>
              <p className={styles.waitTitle}>Claude está escribiendo tu ejercicio…</p>
              <p className={styles.waitText}>Puede tardar hasta 2 minutos. Mantén esta pantalla abierta.</p>
            </div>
            <span className={styles.bar} aria-hidden="true">
              <i />
            </span>
          </div>
        ) : null}

        {failure ? (
          <Banner
            kind="error"
            title="No se ha podido generar el ejercicio"
            action={
              failure.kind === 'settings' ? (
                <Button size="sm" href="/settings">
                  Ir a Ajustes
                </Button>
              ) : null
            }
          >
            {failure.text}
            {failure.issues?.length ? (
              <ul className={styles.issues}>
                {failure.issues.map((issue, i) => (
                  <li key={i}>{issue}</li>
                ))}
              </ul>
            ) : null}
          </Banner>
        ) : null}

        <div className={styles.submit}>
          <Button type="submit" variant="primary" size="lg" icon="sparkles" loading={busy} disabled={exhausted}>
            {busy ? 'Generando…' : 'Generar ejercicio'}
          </Button>
          <p className={styles.cost}>{costLine(usage)}</p>
        </div>
        <p className={styles.privacy}>Se envían a Anthropic la parte, la dificultad y el tema. Nada más.</p>
      </form>
    </div>
  );
}
