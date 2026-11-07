import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Mark } from '../../app/Brand.jsx';
import { Banner } from '../../design/ui/Feedback.jsx';
import { Button } from '../../design/ui/Button.jsx';
import { SegmentedControl, TextField } from '../../design/ui/Field.jsx';
import { useApi } from '../../lib/api/ApiProvider.jsx';
import { errorMessage } from '../../lib/api/errors.js';
import { useProfile } from '../../lib/query/hooks.js';
import { qk } from '../../lib/query/keys.js';
import { navigate } from '../../lib/router/hashLocation.js';
import { markNoveltyShown, markTourPending } from '../../lib/tour/store.js';
import { addDays, dayKey, isValidDayKey } from '../../lib/utils/dates.js';
import { useUpdateProfile } from './useUpdateProfile.js';
import styles from './WelcomePage.module.css';

const GOALS = [
  { value: '30', label: '30 XP', hint: 'Menos de una tarea' },
  { value: '50', label: '50 XP', hint: 'Una tarea al día' },
  { value: '80', label: '80 XP', hint: 'Una tarea y un repaso' },
  { value: '120', label: '120 XP', hint: 'Dos tareas' },
];
const GOAL_NOTE = { 30: '≈ media tarea', 50: '≈ 1 tarea', 80: '≈ 1 tarea y repaso', 120: '≈ 2 tareas' };

/**
 * `/welcome`: first launch. Three steps in one 480 px column: name, exam date and daily goal.
 * Shows a banner when the v1 streak and date were imported. Ends with `onboardingDone: true`.
 */
export default function WelcomePage() {
  const api = useApi();
  const profile = useProfile();
  const legacy = useQuery({ queryKey: qk.migration.legacy, queryFn: ({ signal }) => api.getLegacyStatus({ signal }), retry: false });
  const update = useUpdateProfile({ toast: false });
  const [step, setStep] = useState(0);
  const [name, setName] = useState(null);
  const [examDate, setExamDate] = useState(null);
  const [goal, setGoal] = useState('50');
  const [dateError, setDateError] = useState('');
  const today = dayKey();

  const currentName = name ?? profile.data?.name ?? '';
  const currentDate = examDate ?? profile.data?.examDate ?? '';

  const finish = () => {
    const patch = { name: currentName.trim(), dailyGoalXp: Number(goal), onboardingDone: true };
    if (isValidDayKey(currentDate) && currentDate > today) patch.examDate = currentDate;
    update.mutate(patch, {
      onSuccess: () => {
        // The tour starts by itself only from here (the shell picks the flag up once Home is back).
        markTourPending();
        markNoveltyShown();
        navigate('/', { replace: true });
      },
    });
  };

  const nextFromDate = () => {
    if (currentDate && (!isValidDayKey(currentDate) || currentDate <= today)) {
      setDateError('Esa fecha ya ha pasado. Elige una a partir de mañana.');
      return;
    }
    setDateError('');
    setStep(2);
  };

  const imported = legacy.data?.status === 'imported';

  return (
    <div className={styles.screen}>
      <div className={styles.column}>
        <Mark size={56} className={styles.mark} />
        <p className={`t-small ${styles.steps}`} aria-live="polite">
          Paso {step + 1} de 3
        </p>

        {imported ? (
          <Banner kind="info" className={styles.banner}>
            Hemos traído tu racha y tu fecha de la versión anterior.
          </Banner>
        ) : null}

        <div key={step} className={styles.step}>
          {step === 0 ? (
            <>
              <h1 className="t-h2">¿Cómo te llamas?</h1>
              <TextField
                label="Tu nombre"
                value={currentName}
                maxLength={60}
                autoComplete="given-name"
                // eslint-disable-next-line jsx-a11y/no-autofocus -- single question on a dedicated screen
                autoFocus
                onChange={(event) => setName(event.target.value)}
                onKeyDown={(event) => event.key === 'Enter' && setStep(1)}
                hint="Solo se guarda en tu PC. Puedes dejarlo vacío."
              />
              <div className={styles.actions}>
                <Button variant="primary" size="lg" iconAfter="arrow-right" onClick={() => setStep(1)}>
                  Siguiente
                </Button>
              </div>
            </>
          ) : null}

          {step === 1 ? (
            <>
              <h1 className="t-h2">¿Cuándo es tu examen?</h1>
              <TextField
                label="Fecha del examen"
                type="date"
                min={addDays(today, 1)}
                value={currentDate}
                onChange={(event) => {
                  setExamDate(event.target.value);
                  setDateError('');
                }}
                error={dateError || undefined}
                hint="Con la fecha, el plan de cada día se ajusta a los días que te quedan."
              />
              <div className={styles.actions}>
                <Button variant="ghost" size="lg" icon="arrow-left" onClick={() => setStep(0)}>
                  Atrás
                </Button>
                <Button variant="primary" size="lg" iconAfter="arrow-right" onClick={nextFromDate}>
                  Siguiente
                </Button>
              </div>
              <button
                type="button"
                className={styles.skip}
                onClick={() => {
                  setExamDate('');
                  setDateError('');
                  setStep(2);
                }}
              >
                Aún no lo sé
              </button>
            </>
          ) : null}

          {step === 2 ? (
            <>
              <h1 className="t-h2">¿Cuánto quieres estudiar al día?</h1>
              <SegmentedControl label="Objetivo diario en XP" value={goal} onChange={setGoal} options={GOALS} />
              <p className={styles.goalNote}>{GOAL_NOTE[goal]}. Lo puedes cambiar cuando quieras en Ajustes.</p>
              {update.isError ? (
                <Banner kind="error" title="No he podido guardar">
                  {errorMessage(update.error)}
                </Banner>
              ) : null}
              <div className={styles.actions}>
                <Button variant="ghost" size="lg" icon="arrow-left" onClick={() => setStep(1)}>
                  Atrás
                </Button>
                <Button variant="primary" size="lg" loading={update.isPending} onClick={finish}>
                  Empezar
                </Button>
              </div>
            </>
          ) : null}
        </div>
      </div>
    </div>
  );
}
