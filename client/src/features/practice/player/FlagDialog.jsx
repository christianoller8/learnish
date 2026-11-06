import { useState } from 'react';
import { Button, Dialog } from '../../../design/index.js';
import { useApi } from '../../../lib/api/ApiProvider.jsx';
import { errorMessage } from '../../../lib/api/errors.js';
import { toast } from '../../../lib/toast/store.js';
import styles from './FlagDialog.module.css';

/**
 * "Reportar error" dialog: sends a note about a question to `POST /api/content-flags` so the answer key can be
 * reviewed. `target` is `{ taskId, questionId?, response? }`; `null` keeps it closed.
 * @param {{ target: { taskId: string, questionId?: string, response?: string } | null, onClose: () => void }} props
 */
export function FlagDialog({ target, onClose }) {
  const api = useApi();
  const [note, setNote] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');

  const close = () => {
    setNote('');
    setError('');
    onClose();
  };

  const send = async () => {
    if (!target) return;
    setSending(true);
    setError('');
    try {
      await api.flagContent({ ...target, note: note.trim() || 'Posible error en la pregunta' });
      toast({ kind: 'success', title: 'Gracias, lo revisaremos', body: 'Tu aviso queda guardado para revisar esta pregunta.' });
      close();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setSending(false);
    }
  };

  return (
    <Dialog open={Boolean(target)} onClose={close} labelledBy="flag-title" size="sm">
      <h2 id="flag-title" className="t-h3">
        Reportar un error
      </h2>
      <p className="t-body">¿Qué te parece mal en esta pregunta? Una respuesta válida que no se acepta, una explicación confusa…</p>
      <label className={styles.label} htmlFor="flag-note">
        Tu nota (opcional)
      </label>
      <textarea id="flag-note" className={styles.note} rows={4} maxLength={500} value={note} onChange={(event) => setNote(event.target.value)} data-autofocus />
      {error && (
        <p className={styles.error} role="alert">
          {error}
        </p>
      )}
      <div className={styles.actions}>
        <Button variant="secondary" onClick={close}>
          Cancelar
        </Button>
        <Button variant="primary" loading={sending} onClick={send}>
          Enviar aviso
        </Button>
      </div>
    </Dialog>
  );
}
