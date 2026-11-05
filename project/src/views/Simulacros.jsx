import { EXAMS, TEAL, YELLOW } from '../data/content.js';
import { pad2 } from '../utils/state.js';
import { h1Style, subStyle, cardStyle } from '../components/shared.jsx';

export default function Simulacros({ simulacro, secondsLeft, startExam, toggleRunning, nextSection, abortExam }) {
  const activeExam = simulacro.activeExamId ? EXAMS.find(e => e.id === simulacro.activeExamId) : null;
  const runnerSection = activeExam ? activeExam.sections[simulacro.sectionIndex] : null;
  const secs = secondsLeft;
  const runnerTimeLabel = pad2(Math.floor(secs / 60)) + ':' + pad2(secs % 60);

  return (
    <div>
      <h1 style={h1Style}>Simulacros</h1>
      <p style={subStyle}>Exámenes completos y cronometrados, igual que el día real.</p>

      {!simulacro.activeExamId && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2,1fr)', gap: 18 }}>
          {EXAMS.map(ex => {
            const status = simulacro.examStatus[ex.id] || 'not_started';
            const label = status === 'completed' ? 'Completado' : status === 'in_progress' ? 'En curso' : 'Sin empezar';
            const bg = status === 'completed' ? '#E3F6E9' : status === 'in_progress' ? '#FFF6DC' : '#F4F8F7';
            const color = status === 'completed' ? '#256B39' : status === 'in_progress' ? '#8A6A00' : '#7A9490';
            const startLabel = status === 'completed' ? 'Repetir simulacro' : status === 'in_progress' ? 'Reanudar' : 'Empezar simulacro';
            return (
              <div key={ex.id} style={{ ...cardStyle, padding: 22, display: 'flex', flexDirection: 'column', gap: 12 }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                  <div style={{ fontFamily: "'Poppins',sans-serif", fontWeight: 700, fontSize: 15.5, color: '#1F2937' }}>{ex.title}</div>
                  <span style={{ fontSize: 11, fontWeight: 700, padding: '4px 10px', borderRadius: 999, background: bg, color }}>{label}</span>
                </div>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  {ex.sections.map(sec => (
                    <span key={sec.id} style={{ fontSize: 11.5, background: '#F4F8F7', color: '#516663', padding: '5px 10px', borderRadius: 8 }}>{sec.name} · {sec.minutes}′</span>
                  ))}
                </div>
                <button onClick={() => startExam(ex.id)} style={{ alignSelf: 'flex-start', background: TEAL, color: 'white', border: 'none', fontWeight: 600, fontSize: 13, padding: '10px 20px', borderRadius: 12, cursor: 'pointer', marginTop: 6 }}>{startLabel}</button>
              </div>
            );
          })}
        </div>
      )}

      {simulacro.activeExamId && (
        <div style={{ background: '#FFFFFF', borderRadius: 24, padding: 34, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 16, textAlign: 'center' }}>
          <span style={{ fontSize: 12.5, fontWeight: 700, color: '#3E827A', textTransform: 'uppercase', letterSpacing: '0.05em' }}>{activeExam ? activeExam.title : ''}</span>
          <div style={{ fontFamily: "'Poppins',sans-serif", fontWeight: 700, fontSize: 20, color: '#16413C' }}>{runnerSection ? runnerSection.name : ''}</div>
          <div role="timer" aria-label="Tiempo restante" style={{ fontFamily: "'Poppins',sans-serif", fontWeight: 800, fontSize: 56, color: TEAL, letterSpacing: '0.02em' }}>{runnerTimeLabel}</div>
          <p style={{ maxWidth: 440, color: '#7A9490', fontSize: 13.5 }}>Contenido de esta sección: próximamente añadiremos las preguntas reales. Usa este tiempo para practicar en condiciones de examen.</p>
          <div style={{ display: 'flex', gap: 10 }}>
            <button onClick={toggleRunning} style={{ background: TEAL, color: 'white', border: 'none', fontWeight: 600, fontSize: 13.5, padding: '11px 22px', borderRadius: 12, cursor: 'pointer' }}>{simulacro.running ? 'Pausar' : 'Reanudar'}</button>
            <button onClick={nextSection} style={{ background: YELLOW, color: '#5A4200', border: 'none', fontWeight: 600, fontSize: 13.5, padding: '11px 22px', borderRadius: 12, cursor: 'pointer' }}>{activeExam && simulacro.sectionIndex === activeExam.sections.length - 1 ? 'Finalizar simulacro' : 'Siguiente sección'}</button>
            <button onClick={abortExam} style={{ background: 'none', border: '1px solid #E7EEEC', color: '#94635F', fontWeight: 600, fontSize: 13.5, padding: '11px 22px', borderRadius: 12, cursor: 'pointer' }}>Salir</button>
          </div>
        </div>
      )}
    </div>
  );
}
