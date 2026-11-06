import { THEORY_TOPICS, TEAL } from '../data/content.js';
import { cardStyle, h1Style, subStyle, backBtnStyle, resetBtnStyle } from '../components/shared.jsx';

export default function Teoria({ theoryOpenData, openTheory, closeTheory }) {
  return (
    <div>
      <h1 style={h1Style}>Teoría</h1>
      <p style={subStyle}>Fichas rápidas de cada parte del examen, gramática y vocabulario B2.</p>

      {theoryOpenData ? (
        <div style={{ ...cardStyle, padding: 26 }}>
          <button onClick={closeTheory} style={backBtnStyle}>← Volver a Teoría</button>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 6 }}>
            <div style={{ width: 10, height: 10, borderRadius: '50%', background: theoryOpenData.color }}></div>
            <div style={{ fontFamily: "'Poppins',sans-serif", fontWeight: 700, fontSize: 19, color: '#16413C' }}>{theoryOpenData.title}</div>
          </div>
          <p style={{ color: '#7A9490', fontSize: 13.5, margin: '0 0 18px 0' }}>{theoryOpenData.summary}</p>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {theoryOpenData.bullets.map((b, i) => (
              <div key={i} style={{ display: 'flex', gap: 10, alignItems: 'flex-start' }}>
                <div style={{ width: 6, height: 6, borderRadius: '50%', background: TEAL, marginTop: 7, flexShrink: 0 }}></div>
                <span style={{ fontSize: 13.5, color: '#374151', lineHeight: 1.55 }}>{b}</span>
              </div>
            ))}
          </div>
        </div>
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3,1fr)', gap: 18 }}>
          {THEORY_TOPICS.map(topic => (
            <button key={topic.id} type="button" onClick={() => openTheory(topic.id)} style={{ ...resetBtnStyle, ...cardStyle, cursor: 'pointer', display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div style={{ width: 40, height: 40, borderRadius: 12, display: 'flex', alignItems: 'center', justifyContent: 'center', background: topic.chipBg }}>
                <div style={{ width: 14, height: 14, borderRadius: 4, background: topic.color }}></div>
              </div>
              <div style={{ fontFamily: "'Poppins',sans-serif", fontWeight: 700, fontSize: 14.5, color: '#1F2937' }}>{topic.title}</div>
              <div style={{ fontSize: 12.5, color: '#7A9490', lineHeight: 1.5 }}>{topic.summary}</div>
              <span style={{ fontSize: 12, fontWeight: 600, color: TEAL, marginTop: 4 }}>Ver ficha →</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
