import { useState } from 'react';
import { Button, Icon } from '../../../design/index.js';
import { formatClock } from '../../../lib/utils/format.js';
import { VoiceNotice } from '../../listening/AudioPlayer.jsx';
import { useVoices } from '../../../lib/speech/useVoices.js';
import { useExamTasks } from '../hooks.js';
import { paperLabel } from '../logic.js';
import styles from './PaperIntro.module.css';

const RULES = {
  rue: ['Siete partes seguidas, sin corrección hasta que entregues.', 'Puedes saltar entre partes y volver: tus respuestas se guardan solas.', 'Marca con F (o con el botón) lo que quieras revisar.'],
  writing: ['Parte 1: ensayo obligatorio. Parte 2: una tarea a tu elección.', 'De 140 a 190 palabras cada una; el contador te lo dice.', 'Tu texto se guarda solo. Puntuarás tus textos después, en el informe.'],
  listening: ['El audio suena solo: cada parte dos veces, sin pausa ni transcripción.', 'Ten el volumen listo antes de empezar.', 'Responde mientras escuchas; las respuestas se guardan solas.'],
  speaking: ['Cuatro partes con el examinador por voz y las cuentas atrás del examen.', 'Se graba con tu micrófono; si no puedes, haz la parte sin grabar.', 'El reloj es orientativo. Te autoevaluarás en el informe.'],
};

const GENRE = { article: 'Article', email: 'Email', letter: 'Letter', report: 'Report', review: 'Review' };

/** Choice of the Writing Part 2 task: the options are read from the tasks themselves. */
function Part2Choice({ options, value, onChange }) {
  const tasks = useExamTasks(options);
  return (
    <fieldset className={styles.choice}>
      <legend className="t-h4">Elige tu tarea de la Parte 2</legend>
      <div role="radiogroup" aria-label="Tarea de la Parte 2" className={styles.options}>
        {options.map((id, index) => {
          const task = tasks.data?.[index];
          return (
            <button key={id} type="button" role="radio" aria-checked={value === id} className={styles.option} onClick={() => onChange(id)}>
              <span className={styles.radio} aria-hidden="true" />
              <span>
                <b lang="en">{task ? (GENRE[task.genre] ?? task.genre) : '…'}</b>
                <small lang="en">{task?.context ?? 'Cargando…'}</small>
              </span>
            </button>
          );
        })}
      </div>
    </fieldset>
  );
}

/**
 * Screen before a paper starts (or resumes): what it is, the rules, and for Writing the Part 2 choice.
 * A paper that was running when the app was closed comes back paused: this is where it is resumed.
 *
 * @param {{ paper: any, config: any, resuming: boolean, busy: boolean, onStart: (options: { part2TaskId?: string }) => void, examTitle: string, order: number }} props
 */
export function PaperIntro({ paper, config, resuming, busy, onStart, examTitle, order }) {
  const [choice, setChoice] = useState(paper.part2TaskId ?? null);
  const voices = useVoices();
  const needsChoice = paper.paper === 'writing' && !paper.part2TaskId;
  const options = config?.part2Options ?? [];

  return (
    <main className={styles.root}>
      <p className={styles.kicker}>
        {examTitle} · Paper {order} de 4
      </p>
      <h1 className="t-h1" lang="en">
        {paperLabel(paper.paper)}
      </h1>
      <p className={`t-lead ${styles.lead}`}>
        <Icon name="clock" size={20} /> {resuming ? `Estaba en marcha: te quedan ${formatClock(Math.round(paper.timer.remainingMs / 1000))}.` : `${paper.minutes} minutos.`}
      </p>
      <ul className={styles.rules}>
        {RULES[paper.paper].map((rule) => (
          <li key={rule}>
            <Icon name="check" size={18} /> {rule}
          </li>
        ))}
      </ul>
      {paper.paper === 'listening' && <VoiceNotice voices={voices} />}
      {needsChoice && <Part2Choice options={options} value={choice} onChange={setChoice} />}
      <div className={styles.actions}>
        <Button variant="primary" size="lg" icon="play" loading={busy} disabled={needsChoice && !choice} onClick={() => onStart({ part2TaskId: paper.part2TaskId ?? choice ?? undefined })}>
          {resuming ? 'Reanudar el paper' : 'Empezar el paper'}
        </Button>
        {!resuming && <span className={styles.fine}>El tiempo empieza al pulsar.</span>}
      </div>
    </main>
  );
}
