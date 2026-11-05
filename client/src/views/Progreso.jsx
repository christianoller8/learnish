import { CORAL } from '../data/content.js';
import { historyPoints } from '../utils/state.js';
import { ProgressBarRow, HistoryChart, h1Style, subStyle, cardStyle } from '../components/shared.jsx';

export default function Progreso({ progressBars, weakest, history }) {
  return (
    <div>
      <h1 style={h1Style}>Progreso</h1>
      <p style={subStyle}>Precisión por destreza para saber dónde reforzar.</p>

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 20, marginBottom: 20 }}>
        <div style={{ ...cardStyle, padding: 22, display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div style={{ fontFamily: "'Poppins',sans-serif", fontWeight: 700, fontSize: 14, color: '#16413C' }}>Precisión por destreza</div>
          {progressBars.map(({ key, ...p }) => <ProgressBarRow key={key} {...p} />)}
        </div>
        <div style={{ background: CORAL, borderRadius: 20, padding: 22, color: 'white', display: 'flex', flexDirection: 'column', justifyContent: 'center', gap: 8 }}>
          <span style={{ fontSize: 12, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.04em', opacity: 0.9 }}>Punto débil detectado</span>
          <span style={{ fontFamily: "'Poppins',sans-serif", fontWeight: 700, fontSize: 22 }}>{weakest ? weakest.label : 'Sin datos todavía'}</span>
          <span style={{ fontSize: 13, opacity: 0.95 }}>{weakest ? weakest.pct + '% de acierto ahora mismo · dedícale más tiempo esta semana.' : 'Completa algunos ejercicios en Práctica para detectar dónde reforzar.'}</span>
        </div>
      </div>

      <div style={{ ...cardStyle, padding: 22 }}>
        <div style={{ fontFamily: "'Poppins',sans-serif", fontWeight: 700, fontSize: 14, color: '#16413C', marginBottom: 14 }}>Evolución de la precisión diaria</div>
        <HistoryChart data={historyPoints(history)} big />
      </div>
    </div>
  );
}
