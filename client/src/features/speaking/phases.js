/**
 * Phases of each Speaking part with the timings of ARCHITECTURE §8.13 (constants of the client, not content):
 * P1 20 s per question · P2 60 s long turn + 30 s answer · P3 15 s reading + 120 s conversation + 60 s decision ·
 * P4 40 s per question. `promptIndex` is the index sent with the recording.
 *
 * @typedef {{ id: string, label: string, seconds: number, text: string, recordable: boolean, promptIndex: number | null, hint?: string }} Phase
 */

const PART_NAMES = { 'speaking.p1': 'Interview', 'speaking.p2': 'Long turn', 'speaking.p3': 'Collaborative task', 'speaking.p4': 'Discussion' };

/** @param {string} type */
export const partTitle = (type) => PART_NAMES[type] ?? type;

/**
 * @param {any} task public Speaking task
 * @returns {Phase[]}
 */
export function buildPhases(task) {
  switch (task?.type) {
    case 'speaking.p1':
      return (task.questions ?? []).map((text, index, list) => ({
        id: `q${index + 1}`,
        label: `Pregunta ${index + 1} de ${list.length}`,
        seconds: 20,
        text,
        recordable: true,
        promptIndex: index,
        hint: 'Responde con dos o tres frases.',
      }));
    case 'speaking.p2': {
      const phases = [
        { id: 'long-turn', label: 'Tu turno largo', seconds: 60, text: task.question, recordable: true, promptIndex: 0, hint: 'Compara las dos escenas y responde a la pregunta.' },
      ];
      if (task.followUp) {
        phases.push({ id: 'follow-up', label: 'Pregunta del compañero', seconds: 30, text: task.followUp, recordable: true, promptIndex: 1, hint: 'Responde en unos 30 segundos.' });
      }
      return phases;
    }
    case 'speaking.p3':
      return [
        { id: 'read', label: 'Lee las ideas', seconds: 15, text: task.centralQuestion, recordable: false, promptIndex: null, hint: 'Tienes unos segundos para leer. Aún no hables.' },
        { id: 'discuss', label: 'Conversación', seconds: 120, text: task.centralQuestion, recordable: true, promptIndex: 0, hint: 'Habla de las ideas con tu compañero imaginario.' },
        { id: 'decide', label: 'Decisión', seconds: 60, text: task.decisionQuestion, recordable: true, promptIndex: 1, hint: 'Poneos de acuerdo.' },
      ];
    case 'speaking.p4':
      return (task.questions ?? []).map((text, index, list) => ({
        id: `q${index + 1}`,
        label: `Pregunta ${index + 1} de ${list.length}`,
        seconds: 40,
        text,
        recordable: true,
        promptIndex: index,
        hint: 'Da tu opinión y justifícala.',
      }));
    default:
      return [];
  }
}

/** @param {Phase[]} phases */
export const totalSeconds = (phases) => phases.reduce((sum, p) => sum + p.seconds, 0);

/** "20 s", "1 minuto", "1 min 30 s", "2 minutos". @param {number} seconds */
export function formatPhaseSeconds(seconds) {
  if (seconds < 60) return `${seconds} s`;
  const minutes = Math.floor(seconds / 60);
  const rest = seconds % 60;
  if (rest === 0) return minutes === 1 ? '1 minuto' : `${minutes} minutos`;
  return `${minutes} min ${rest} s`;
}
