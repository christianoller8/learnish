import { useState } from 'react';
import styles from './Pruebas.module.css';

const SNIPPET = `const [contador, setContador] = useState(0);
<button onClick={() => setContador(contador + 1)}>Sumar 1</button>`;

/** Pruebas: the user's sandbox. Logic is unchanged from v1; only the styling moved to design tokens. */
export default function Pruebas() {
  const [contador, setContador] = useState(0);

  return (
    <div className={styles.page}>
      <h1 className="t-h2">Pruebas</h1>
      <p className={`t-lead ${styles.lead}`}>Tu campo de pruebas: experimenta aquí lo que vas aprendiendo.</p>

      <section className={styles.panel} aria-labelledby="sandbox-example">
        <h2 id="sandbox-example" className="t-h4">
          Ejemplo: estado con useState
        </h2>
        <output className={`t-num-xl ${styles.counter}`} aria-live="polite">
          {contador}
        </output>
        <button type="button" className={styles.button} onClick={() => setContador(contador + 1)}>
          Sumar 1
        </button>
        <pre className={styles.code}>
          <code>{SNIPPET}</code>
        </pre>
      </section>

      <p className={`t-small ${styles.note}`}>Lo que hagas aquí no cuenta para tus estadísticas.</p>

      {/* --- Tu zona: añade aquí tus propios experimentos --- */}
    </div>
  );
}
