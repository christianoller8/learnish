import { useState } from 'react';
import { h1Style, subStyle, cardStyle } from '../components/shared.jsx';

export default function Pruebas() {
  const [contador, setContador] = useState(0);

  return (
    <div>
      <h1 style={h1Style}>Pruebas</h1>
      <p style={subStyle}>Tu campo de pruebas: experimenta aquí lo que vas aprendiendo.</p>

      <div style={{ ...cardStyle, padding: 22, display: 'flex', flexDirection: 'column', gap: 16, alignItems: 'flex-start' }}>
        <div style={{ fontFamily: "'Poppins',sans-serif", fontWeight: 700, fontSize: 14, color: '#16413C' }}>
          Ejemplo: estado con useState
        </div>
        <div style={{ fontSize: 36, fontFamily: "'Poppins',sans-serif", fontWeight: 800, color: '#1F9C90' }}>
          {contador}
        </div>
        <button
          onClick={() => setContador(contador + 1)}
          style={{ background: '#1F9C90', color: 'white', border: 'none', borderRadius: 12, padding: '10px 18px', fontWeight: 700, cursor: 'pointer', fontFamily: "'Inter',sans-serif" }}
        >
          Sumar 1
        </button>
      </div>

      {/* --- Tu zona: añade aquí tus propios experimentos --- */}
    </div>
  );
}
