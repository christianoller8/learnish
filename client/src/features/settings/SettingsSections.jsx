import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { useTheme } from '../../app/ThemeProvider.jsx';
import { Banner } from '../../design/ui/Feedback.jsx';
import { Button } from '../../design/ui/Button.jsx';
import { ConfirmDialog } from '../../design/ui/Dialog.jsx';
import { SegmentedControl, Select, Switch, TextField } from '../../design/ui/Field.jsx';
import { Kbd } from '../../design/ui/Tags.jsx';
import { SHORTCUTS } from '../../app/nav.js';
import { useApi } from '../../lib/api/ApiProvider.jsx';
import { errorMessage } from '../../lib/api/errors.js';
import { useAiSettings } from '../../lib/query/hooks.js';
import { qk } from '../../lib/query/keys.js';
import { soundEngine } from '../../lib/sound/instance.js';
import { isReducedMotion } from '../../lib/theme/preferences.js';
import { startGuidedTour } from '../../lib/tour/launch.js';
import { toast } from '../../lib/toast/store.js';
import { dayKey, addDays, formatLongDate, isValidDayKey } from '../../lib/utils/dates.js';
import { formatNumber } from '../../lib/utils/format.js';
import { useQuery } from '@tanstack/react-query';
import { useUpdateProfile } from './useUpdateProfile.js';
import styles from './SettingsPage.module.css';

/** Section wrapper: a heading, an optional sentence and a hairline above (except the first). */
export function Section({ id, title, lead, children }) {
  return (
    <section className={styles.section} aria-labelledby={id}>
      <h2 id={id} className="t-h3">
        {title}
      </h2>
      {lead ? <p className={styles.lead}>{lead}</p> : null}
      <div className={styles.body}>{children}</div>
    </section>
  );
}

/** Goal values are multiples of 10 between 10 and 200 (ARCHITECTURE §6.7). */
export const isValidGoal = (value) => Number.isInteger(value) && value >= 10 && value <= 200 && value % 10 === 0;

export function ProfileSection({ profile }) {
  const update = useUpdateProfile();
  const [name, setName] = useState(profile.name);
  const [goal, setGoal] = useState(String(profile.dailyGoalXp));
  const [goalError, setGoalError] = useState('');
  const [dateError, setDateError] = useState('');
  const today = dayKey();

  const saveName = () => {
    const next = name.trim();
    if (next !== profile.name) update.mutate({ name: next });
  };
  const saveGoal = () => {
    const value = Number(goal);
    if (!isValidGoal(value)) {
      setGoalError('Elige un múltiplo de 10 entre 10 y 200 XP.');
      return;
    }
    setGoalError('');
    if (value !== profile.dailyGoalXp) update.mutate({ dailyGoalXp: value });
  };
  const saveDate = (value) => {
    if (!value) return;
    if (!isValidDayKey(value) || value <= today) {
      setDateError('Esa fecha ya ha pasado. Elige una a partir de mañana.');
      return;
    }
    setDateError('');
    update.mutate({ examDate: value });
  };

  return (
    <Section id="settings-profile" title="Perfil">
      <TextField
        label="Nombre"
        value={name}
        maxLength={60}
        autoComplete="given-name"
        onChange={(event) => setName(event.target.value)}
        onBlur={saveName}
        onKeyDown={(event) => event.key === 'Enter' && event.currentTarget.blur()}
        error={update.isError && update.variables && 'name' in update.variables ? errorMessage(update.error) : undefined}
      />
      <div className={styles.dateRow}>
        <TextField
          label="Fecha del examen"
          type="date"
          min={addDays(today, 1)}
          defaultValue={profile.examDate ?? ''}
          key={profile.examDate ?? 'none'}
          onChange={(event) => saveDate(event.target.value)}
          error={dateError || undefined}
          hint={profile.examDate ? formatLongDate(profile.examDate, { year: true }) : 'Aún sin fecha: el plan se prepara para una preparación sin prisa.'}
        />
        {profile.examDate ? (
          <Button variant="ghost" size="sm" onClick={() => update.mutate({ examDate: null })}>
            Quitar fecha
          </Button>
        ) : null}
      </div>
      <TextField
        label="Objetivo diario (XP)"
        type="number"
        inputMode="numeric"
        min={10}
        max={200}
        step={10}
        value={goal}
        onChange={(event) => {
          setGoal(event.target.value);
          setGoalError('');
        }}
        onBlur={saveGoal}
        onKeyDown={(event) => event.key === 'Enter' && event.currentTarget.blur()}
        error={goalError || undefined}
        hint="Un múltiplo de 10 entre 10 y 200. Con 50 XP basta una tarea al día."
      />
      <div className={styles.row}>
        <span className={styles.label}>Nota que quieres alcanzar</span>
        <SegmentedControl
          label="Nota que quieres alcanzar"
          value={String(profile.targetScale ?? 160)}
          onChange={(value) => update.mutate({ targetScale: Number(value) })}
          options={[
            { value: '160', label: 'B2 (160)' },
            { value: '173', label: 'B2 grado B (173)' },
            { value: '180', label: 'C1 (180)' },
          ]}
        />
        <p className={styles.hint}>Progreso compara tu nota estimada con esta escala Cambridge.</p>
      </div>
    </Section>
  );
}

export function AppearanceSection({ profile }) {
  const { theme, motion, readingSize, contrast, setTheme, setMotion, setReadingSize, setContrast } = useTheme();
  const update = useUpdateProfile();
  return (
    <Section id="settings-appearance" title="Apariencia">
      <div className={styles.row}>
        <span className={styles.label} id="theme-label">
          Tema
        </span>
        <SegmentedControl
          label="Tema"
          value={theme}
          onChange={setTheme}
          options={[
            { value: 'system', label: 'Según el sistema', icon: 'monitor' },
            { value: 'light', label: 'Claro', icon: 'sun' },
            { value: 'dark', label: 'Oscuro', icon: 'moon' },
          ]}
        />
      </div>
      <div className={styles.row}>
        <span className={styles.label}>Animaciones</span>
        <SegmentedControl
          label="Animaciones"
          value={motion}
          onChange={setMotion}
          options={[
            { value: 'system', label: 'Según el sistema' },
            { value: 'full', label: 'Completas' },
            { value: 'reduce', label: 'Reducidas' },
          ]}
        />
      </div>
      <div className={styles.row}>
        <span className={styles.label}>Tamaño del texto en inglés</span>
        <SegmentedControl
          label="Tamaño del texto en inglés"
          value={readingSize}
          onChange={setReadingSize}
          options={[
            { value: 's', label: 'Pequeño' },
            { value: 'm', label: 'Normal' },
            { value: 'l', label: 'Grande' },
            { value: 'xl', label: 'Muy grande' },
          ]}
        />
        <p className={`t-en-body ${styles.sample}`} lang="en">
          The quick decision to travel by train surprised everyone.
        </p>
        <p className={styles.hint}>Afecta a los textos largos del examen: lecturas, huecos, transcripciones y tus redacciones.</p>
      </div>
      <div className={styles.switchRow}>
        <div>
          <span className={styles.label} id="contrast-label">
            Contraste alto
          </span>
          <p className={styles.hint}>Si lo dejas apagado, sigue al sistema: se activa solo si Windows lo pide. Aquí puedes forzarlo.</p>
        </div>
        <Switch label="Contraste alto" checked={contrast === 'more'} onChange={(checked) => setContrast(checked ? 'more' : 'system')} />
      </div>
      <div className={styles.switchRow}>
        <div>
          <span className={styles.label}>Confeti</span>
          <p className={styles.hint}>Celebraciones con confeti al subir de nivel o ganar una insignia. Con animaciones reducidas nunca aparece.</p>
        </div>
        <Switch label="Confeti" checked={profile.confetti} onChange={(checked) => update.mutate({ confetti: checked })} />
      </div>
      <div className={styles.switchRow}>
        <div>
          <span className={styles.label}>Sonidos</span>
          <p className={styles.hint}>Sonidos breves al acertar o fallar y al celebrar. Vienen apagados: nunca suenan en un simulacro ni con la pestaña oculta.</p>
          <Button
            size="sm"
            variant="secondary"
            icon="volume"
            className={styles.testSound}
            onClick={() => {
              // A click is a gesture, so the audio context can start here even before the first answer.
              soundEngine.unlock();
              soundEngine.play('correct', { reduced: isReducedMotion() });
              setTimeout(() => soundEngine.play('goal', { reduced: isReducedMotion() }), 260);
            }}
          >
            Probar sonido
          </Button>
        </div>
        <Switch label="Sonidos" checked={Boolean(profile.sounds)} onChange={(checked) => update.mutate({ sounds: checked })} />
      </div>
    </Section>
  );
}

const RATE_KEY = 'learnish.listening.rate';
const VOICE_KEY = 'learnish.listening.voice';
const read = (key, fallback) => {
  try {
    return localStorage.getItem(key) ?? fallback;
  } catch {
    return fallback;
  }
};
const write = (key, value) => {
  try {
    localStorage.setItem(key, value);
  } catch {
    /* storage blocked */
  }
};

/** Listening voice and default speed. Stored in localStorage (`learnish.listening.voice`, `.rate`) for the player. */
export function ListeningSection() {
  const [voices, setVoices] = useState([]);
  const [voice, setVoice] = useState(() => read(VOICE_KEY, ''));
  const [rate, setRate] = useState(() => read(RATE_KEY, '1'));

  useEffect(() => {
    const synth = window.speechSynthesis;
    if (!synth) return undefined;
    const load = () => setVoices(synth.getVoices().filter((v) => v.lang?.toLowerCase().startsWith('en')));
    load();
    synth.addEventListener?.('voiceschanged', load);
    return () => synth.removeEventListener?.('voiceschanged', load);
  }, []);

  const test = () => {
    const synth = window.speechSynthesis;
    if (!synth) return;
    synth.cancel();
    const utterance = new SpeechSynthesisUtterance('The meeting has been moved to Thursday afternoon.');
    utterance.lang = 'en-GB';
    utterance.rate = Number(rate);
    const chosen = voices.find((v) => v.voiceURI === voice);
    if (chosen) utterance.voice = chosen;
    synth.speak(utterance);
  };

  return (
    <Section id="settings-listening" title="Listening" lead="Las voces las pone tu navegador. Con una voz británica natural el audio se parece más al examen.">
      {voices.length === 0 ? (
        <Banner kind="warning" title="No encuentro ninguna voz inglesa">
          En Windows: Configuración, Hora e idioma, Voz, Agregar voces.
        </Banner>
      ) : (
        <div className={styles.voiceRow}>
          <Select
            label="Voz inglesa"
            value={voice}
            onChange={(event) => {
              setVoice(event.target.value);
              write(VOICE_KEY, event.target.value);
            }}
            fieldClassName={styles.grow}
          >
            <option value="">Elegir automáticamente</option>
            {voices.map((v) => (
              <option key={v.voiceURI} value={v.voiceURI}>
                {v.name} ({v.lang})
              </option>
            ))}
          </Select>
          <Button variant="secondary" icon="volume" onClick={test}>
            Probar voz
          </Button>
        </div>
      )}
      <div className={styles.row}>
        <span className={styles.label}>Velocidad por defecto</span>
        <SegmentedControl
          label="Velocidad por defecto"
          value={rate}
          onChange={(value) => {
            setRate(value);
            write(RATE_KEY, value);
          }}
          options={[
            { value: '0.85', label: '0,85×' },
            { value: '1', label: '1×' },
          ]}
        />
      </div>
    </Section>
  );
}

/** How the key is stored at rest, in words (MEJORAS R16). */
export function keyStorageLabel(storage) {
  if (storage === 'dpapi') return 'Guardada cifrada con tu usuario de Windows.';
  if (storage === 'aes-gcm') return 'Guardada cifrada con una clave local.';
  if (storage === 'plain') return 'Guardada sin cifrar: se cifrará la próxima vez que arranque Learnish.';
  return 'Guardada en el servidor.';
}

const MODEL_NAMES = { 'claude-opus-5-5': 'Claude Opus 5.5', 'claude-haiku-5-5': 'Claude Haiku 5.5' };

const usd = (value) => new Intl.NumberFormat('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 4 }).format(value ?? 0);

/** One row per AI feature: model, uses today against the daily limit, and the cost of one use. */
export function AiUsageTable({ features, spentTodayUsd }) {
  return (
    <div className={styles.usage}>
      <table className={styles.usageTable}>
        <caption className={styles.label}>Uso de hoy por función</caption>
        <thead>
          <tr>
            <th scope="col">Función</th>
            <th scope="col">Modelo</th>
            <th scope="col">Hoy</th>
            <th scope="col">Coste por uso</th>
          </tr>
        </thead>
        <tbody>
          {features.map((feature) => (
            <tr key={feature.id}>
              <th scope="row">{feature.labelEs}</th>
              <td>{MODEL_NAMES[feature.model] ?? feature.model}</td>
              <td className="t-num">
                {formatNumber(feature.usedToday)} de {formatNumber(feature.dailyLimit)}
              </td>
              <td className="t-num">{feature.costEstimateUsd} US$</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className={styles.hint}>Gasto estimado hoy: {usd(spentTodayUsd)} US$. Es orientativo; la cifra real la ve Anthropic en tu cuenta.</p>
    </div>
  );
}

/** Browser speech recognition consent (R19): the same switch as the one the Speaking page asks for the first time. */
export function SpeechSection({ profile }) {
  const update = useUpdateProfile();
  return (
    <Section id="settings-speech" title="Transcripción de voz" lead="Opcional. Para pedir feedback de Speaking hace falta el texto de lo que has dicho.">
      <div className={styles.switchRow}>
        <div>
          <span className={styles.label}>Transcribir lo que digo en Speaking</span>
          <p className={styles.hint}>
            Para transcribir lo que dices, el navegador envía el audio a su servicio de reconocimiento de voz en línea (Microsoft en Edge, Google en Chrome). Learnish no envía el audio a ningún otro sitio y solo guarda el texto en tu PC.
          </p>
        </div>
        <Switch label="Transcripción de voz" checked={Boolean(profile.speechConsent)} onChange={(checked) => update.mutate({ speechConsent: checked })} disabled={update.isPending} />
      </div>
    </Section>
  );
}

/** Anthropic key: write-only masked field, save / change / test / remove, consent and today's usage. */
export function AiSection({ profile }) {
  const api = useApi();
  const queryClient = useQueryClient();
  const settings = useAiSettings();
  const update = useUpdateProfile();
  const [editing, setEditing] = useState(false);
  const [key, setKey] = useState('');
  const [confirmRemove, setConfirmRemove] = useState(false);
  const [testResult, setTestResult] = useState(null);
  const inputRef = useRef(null);

  const data = settings.data;
  const configured = Boolean(data?.configured);
  const showInput = !configured || editing;

  const save = useMutation({
    mutationFn: () => api.saveApiKey(key.trim()),
    onSuccess: (saved) => {
      queryClient.setQueryData(qk.settings.ai, saved);
      setKey('');
      setEditing(false);
      setTestResult(null);
      toast({ kind: 'success', title: 'Clave guardada', body: 'Se guarda solo en tu servidor local.', key: 'saved', duration: 2600 });
    },
  });
  const test = useMutation({
    mutationFn: () => api.testApiKey(),
    onSuccess: (result) => {
      setTestResult(result);
      queryClient.invalidateQueries({ queryKey: qk.settings.ai });
    },
  });
  const remove = useMutation({
    mutationFn: () => api.deleteApiKey(),
    onSuccess: () => {
      setConfirmRemove(false);
      setTestResult(null);
      queryClient.invalidateQueries({ queryKey: qk.settings.ai });
      toast({ kind: 'success', title: 'Clave eliminada', key: 'saved', duration: 2600 });
    },
  });
  const consent = useMutation({
    mutationFn: (checked) => api.updateProfile({ aiConsent: checked }),
    onSuccess: (saved) => {
      queryClient.setQueryData(qk.profile, saved);
      queryClient.invalidateQueries({ queryKey: qk.settings.ai });
      toast({ kind: 'success', title: 'Guardado', key: 'saved', duration: 2200 });
    },
  });

  useEffect(() => {
    if (editing) inputRef.current?.focus();
  }, [editing]);

  const onSubmit = (event) => {
    event.preventDefault();
    if (key.trim()) save.mutate();
  };
  const keyError = save.isError ? (save.error?.code === 'VALIDATION_ERROR' ? 'La clave no funciona. Revisa que la has copiado entera.' : errorMessage(save.error)) : undefined;

  return (
    <Section id="settings-ai" title="Feedback con IA" lead="Opcional. Claude corrige tus redacciones, te explica los errores, crea ejercicios nuevos y da feedback de Speaking.">
      <form onSubmit={onSubmit} className={styles.keyForm} noValidate>
        {showInput ? (
          <TextField
            ref={inputRef}
            label="Clave de la API de Anthropic"
            type="password"
            autoComplete="off"
            spellCheck={false}
            placeholder="sk-ant-…"
            value={key}
            onChange={(event) => setKey(event.target.value)}
            error={keyError}
            hint="La clave se guarda solo en el servidor de tu PC. Nunca vuelve al navegador."
            endAction={
              <>
                {editing ? (
                  <Button size="sm" variant="ghost" onClick={() => { setEditing(false); setKey(''); save.reset(); }}>
                    Cancelar
                  </Button>
                ) : null}
                <Button type="submit" size="sm" variant="primary" loading={save.isPending} disabled={!key.trim()}>
                  Guardar
                </Button>
              </>
            }
          />
        ) : (
          <div className={styles.keyBox}>
            <span className={styles.label}>Clave de la API de Anthropic</span>
            <div className={styles.keyLine}>
              <code className={styles.masked}>{data?.maskedKey}</code>
              <div className={styles.keyActions}>
                <Button size="sm" variant="secondary" onClick={() => setEditing(true)}>
                  Cambiar
                </Button>
                <Button size="sm" variant="secondary" loading={test.isPending} onClick={() => test.mutate()}>
                  Probar
                </Button>
                <Button size="sm" variant="ghost" onClick={() => setConfirmRemove(true)}>
                  Quitar
                </Button>
              </div>
            </div>
            <p className={styles.hint}>
              {keyStorageLabel(data?.keyStorage)} Solo se muestran los últimos 4 caracteres.
            </p>
          </div>
        )}
      </form>

      {configured && data?.keyReadable === false ? (
        <Banner
          kind="warning"
          title="No puedo leer la clave guardada"
          action={
            !editing ? (
              <Button size="sm" variant="secondary" onClick={() => setEditing(true)}>
                Pegar la clave
              </Button>
            ) : null
          }
        >
          Vuelve a pegarla. Pasa si cambia el usuario de Windows o falta el fichero <code>data/secret.key</code>.
        </Banner>
      ) : null}

      {testResult ? (
        testResult.ok ? (
          <Banner kind="success" title="La clave funciona" />
        ) : (
          <Banner kind="error" title="La clave no funciona">
            {testResult.error?.message}
          </Banner>
        )
      ) : null}
      {test.isError ? <Banner kind="error" title="No he podido comprobar la clave">{errorMessage(test.error)}</Banner> : null}

      <div className={styles.switchRow}>
        <div>
          <span className={styles.label} id="ai-consent-label">
            Enviar a Anthropic lo que pida a la IA
          </span>
          <p className={styles.hint}>
            Lo que pidas a la IA se envía a Anthropic: tus redacciones, las respuestas que quieras que te explique, las transcripciones de Speaking y las peticiones de ejercicios nuevos. No se envía nada más.
          </p>
        </div>
        <Switch label="Consentimiento para el feedback con IA" checked={Boolean(profile.aiConsent)} onChange={(checked) => consent.mutate(checked)} disabled={update.isPending || consent.isPending} />
      </div>

      {data?.features?.length ? <AiUsageTable features={data.features} spentTodayUsd={data.spentTodayUsd} /> : null}

      <ConfirmDialog
        open={confirmRemove}
        title="¿Quitar la clave de la API?"
        text="El feedback con IA dejará de funcionar hasta que añadas otra."
        confirmLabel="Quitar"
        danger
        loading={remove.isPending}
        onConfirm={() => remove.mutate()}
        onCancel={() => setConfirmRemove(false)}
      />
    </Section>
  );
}

/** Replays the guided tour (R20), even when it was already done. */
export function TourSection() {
  return (
    <Section id="settings-tour" title="Visita guiada" lead="Un repaso de 30 segundos por las secciones de Learnish.">
      <div>
        <Button variant="secondary" icon="sparkles" onClick={startGuidedTour}>
          Repetir la visita guiada
        </Button>
      </div>
    </Section>
  );
}

export function ShortcutsSection() {
  return (
    <Section id="settings-shortcuts" title="Atajos de teclado">
      <dl className={styles.shortcuts}>
        {SHORTCUTS.map((s) => (
          <div key={`${s.scope}-${s.text}`} className={styles.shortcut}>
            <dt>
              {s.keys.map((k, i) => (k === '–' ? <span key={i} aria-hidden="true"> a </span> : <Kbd key={i}>{k}</Kbd>))}
            </dt>
            <dd>
              <span className={styles.scope}>{s.scope}</span> {s.text}
            </dd>
          </div>
        ))}
      </dl>
    </Section>
  );
}

/**
 * "hoy", "ayer", a long date or "Aún no hay copia" for the last daily backup (R4).
 * @param {string|null|undefined} day
 * @param {string} today
 */
export function lastBackupText(day, today) {
  if (!day) return 'Aún no hay copia.';
  if (day === today) return 'Hoy';
  if (day === addDays(today, -1)) return 'Ayer';
  return formatLongDate(day, { year: true });
}

export function AboutSection() {
  const api = useApi();
  const health = useQuery({ queryKey: qk.health, queryFn: ({ signal }) => api.getHealth({ signal }) });
  const legacy = useQuery({ queryKey: qk.migration.legacy, queryFn: ({ signal }) => api.getLegacyStatus({ signal }) });
  const h = health.data;
  const l = legacy.data;
  return (
    <Section id="settings-about" title="Acerca de">
      {h ? (
        <dl className={styles.facts}>
          <div>
            <dt>Versión</dt>
            <dd>{h.version}</dd>
          </div>
          <div>
            <dt>Contenido</dt>
            <dd>
              {formatNumber(h.content.counts.tasks)} tareas, {formatNumber(h.content.counts.questions)} preguntas y {formatNumber(h.content.counts.theory)} fichas
            </dd>
          </div>
          <div>
            <dt>Base de datos</dt>
            <dd>{h.sqliteDriver}</dd>
          </div>
          <div>
            <dt>Tus datos</dt>
            <dd>
              Carpeta <code>data</code> dentro de la carpeta de LEARNISH. La copia diaria (7 días) está en <code>data/backups</code>.
            </dd>
          </div>
          <div>
            <dt>Última copia</dt>
            <dd>{lastBackupText(h.lastBackupDay, h.today)}</dd>
          </div>
          <div>
            <dt>Versión anterior</dt>
            <dd>
              {l?.status === 'imported'
                ? `Importada${l.summary ? `: ${l.summary.studyDaysImported} días de estudio y ${formatNumber(l.summary.xpGranted)} XP` : ''}.`
                : l?.status === 'pending'
                  ? 'Sin importar. Si usabas la versión anterior, abre esta página desde http://localhost:5173 una vez.'
                  : 'Sin datos.'}
            </dd>
          </div>
        </dl>
      ) : (
        <p className={styles.hint}>No puedo leer el estado del servidor.</p>
      )}
      {h && !h.content.ok ? (
        <Banner kind="warning" title="Hay errores en el contenido">
          {h.content.errorCount} errores al cargar el contenido. Ejecuta <code>npm run validate:content</code> para verlos.
        </Banner>
      ) : null}
    </Section>
  );
}
