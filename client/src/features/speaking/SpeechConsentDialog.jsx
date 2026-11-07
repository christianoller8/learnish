import { Button, Dialog } from '../../design/index.js';
import styles from './SpeechConsentDialog.module.css';

/**
 * Own consent for the browser's speech recognition (R19). It is not the AI consent: it covers the audio that
 * the browser sends to its online recognition service while a take is recorded. Asked once, before the first take.
 * @param {{ open: boolean, busy?: boolean, onAccept: () => void, onDecline: () => void }} props
 */
export function SpeechConsentDialog({ open, busy = false, onAccept, onDecline }) {
  return (
    <Dialog open={open} onClose={onDecline} labelledBy="speech-consent-title" describedBy="speech-consent-text" size="sm" dismissible={!busy}>
      <h2 id="speech-consent-title" className="t-h3">
        ¿Transcribir lo que dices?
      </h2>
      <p id="speech-consent-text" className={`t-body ${styles.text}`}>
        Para transcribir lo que dices, el navegador envía el audio a su servicio de reconocimiento de voz en línea (Microsoft en Edge, Google en Chrome). Learnish no envía el audio a ningún otro sitio y solo guarda el texto en tu PC.
      </p>
      <p className={styles.note}>Puedes cambiarlo cuando quieras en Ajustes. Sin transcripción puedes grabar y autoevaluarte igual, o escribir tú lo que has dicho.</p>
      <div className={styles.actions}>
        <Button variant="secondary" onClick={onDecline} disabled={busy}>
          Ahora no
        </Button>
        <Button variant="primary" icon="mic" loading={busy} onClick={onAccept} data-autofocus>
          Activar la transcripción
        </Button>
      </div>
    </Dialog>
  );
}
