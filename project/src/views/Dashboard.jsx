import { SKILL_META, CORAL, YELLOW } from '../data/content.js';
import { SkillRing, HistoryChart, cardStyle, h1Style, subStyle, resetBtnStyle } from '../components/shared.jsx';
import { IconFlame } from '../components/Icons.jsx';
import { historyPoints } from '../utils/state.js';

export default function Dashboard({
  daysLeft, examDate, examLabel, setExamDate, studiedToday, markStudiedToday, streak, pctOf,
  exercisesCompleted, examsCompletedCount, todayTasks, toggleTask, history,
}) {
  return (
    <div>
      <h1 style={h1Style}>¡Hola! Vamos a por el B2 💪</h1>
      <p style={subStyle}>{examLabel && daysLeft >= 0 ? 'Esto es lo que toca hoy para llegar preparado al ' + examLabel + '.' : 'Esto es lo que toca hoy para seguir mejorando.'}</p>

      <div style={{ display: 'grid', gridTemplateColumns: '1.5fr 1fr', gap: 20, marginBottom: 20 }}>
        <div style={{ position: 'relative', overflow: 'hidden', background: 'linear-gradient(120deg,#1F9C90,#28B3A5)', borderRadius: 24, padding: '28px 30px', color: 'white', display: 'flex', flexDirection: 'column', justifyContent: 'center', gap: 10, minHeight: 170 }}>
          <div style={{ position: 'absolute', width: 180, height: 180, borderRadius: '50%', background: 'rgba(255,255,255,0.08)', top: -60, right: -40 }}></div>
          <div style={{ position: 'absolute', width: 110, height: 110, borderRadius: '50%', background: 'rgba(255,255,255,0.08)', bottom: -50, right: 60 }}></div>
          <span style={{ fontFamily: "'Poppins',sans-serif", fontWeight: 700, fontSize: 22, position: 'relative' }}>{daysLeft === null ? 'Elige la fecha de tu Cambridge B2 First'
            : daysLeft < 0 ? 'Tu fecha de examen ya pasó'
            : daysLeft === 0 ? '¡El examen es hoy!'
            : 'Quedan ' + daysLeft + (daysLeft === 1 ? ' día' : ' días') + ' para tu Cambridge B2 First'}</span>
          <span style={{ fontSize: 13.5, opacity: 0.9, position: 'relative', maxWidth: 420, display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <label htmlFor="exam-date">{examLabel ? 'Examen el ' + examLabel : 'Fecha del examen'} ·</label>
            <input id="exam-date" type="date" value={examDate || ''} onChange={e => setExamDate(e.target.value)}
              style={{ border: 'none', borderRadius: 8, padding: '4px 8px', fontSize: 12.5, color: '#16413C', background: 'rgba(255,255,255,0.9)' }} />
          </span>
          <button onClick={markStudiedToday} disabled={studiedToday} style={{
            alignSelf: 'flex-start', position: 'relative', marginTop: 4,
            background: studiedToday ? 'rgba(255,255,255,0.25)' : '#FFFFFF', color: studiedToday ? '#FFFFFF' : '#16413C',
            border: 'none', fontWeight: 700, fontSize: 13, padding: '10px 18px', borderRadius: 12, cursor: studiedToday ? 'default' : 'pointer',
          }}>{studiedToday ? '✓ Hoy ya has estudiado' : 'Marcar hoy como estudiado'}</button>
        </div>
        <div style={{ background: '#FFFFFF', borderRadius: 24, padding: 24, display: 'flex', flexDirection: 'column', justifyContent: 'center', alignItems: 'center', gap: 6, textAlign: 'center' }}>
          <IconFlame size={34} />
          <div style={{ fontFamily: "'Poppins',sans-serif", fontWeight: 700, fontSize: 26, color: '#16413C' }}>{streak}</div>
          <div style={{ fontSize: 12.5, color: '#7A9490' }}>días de racha de estudio</div>
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4,1fr)', gap: 18, marginBottom: 20 }}>
        {Object.keys(SKILL_META).map(key => (
          <SkillRing key={key} label={SKILL_META[key].label} pct={pctOf(key)} color={SKILL_META[key].color} />
        ))}
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1.4fr', gap: 20 }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
          <div style={{ background: CORAL, borderRadius: 20, padding: 20, color: 'white' }}>
            <div style={{ fontFamily: "'Poppins',sans-serif", fontWeight: 700, fontSize: 26 }}>{exercisesCompleted}</div>
            <div style={{ fontSize: 12.5, opacity: 0.95 }}>ejercicios completados</div>
          </div>
          <div style={{ background: YELLOW, borderRadius: 20, padding: 20, color: '#5A4200' }}>
            <div style={{ fontFamily: "'Poppins',sans-serif", fontWeight: 700, fontSize: 26 }}>{examsCompletedCount}</div>
            <div style={{ fontSize: 12.5, opacity: 0.85 }}>simulacros completados</div>
          </div>
        </div>

        <div style={cardStyle}>
          <div style={{ fontFamily: "'Poppins',sans-serif", fontWeight: 700, fontSize: 14, color: '#16413C', marginBottom: 14 }}>Qué toca hoy</div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {todayTasks.map(t => (
              <button key={t.id} type="button" role="checkbox" aria-checked={t.done} onClick={() => toggleTask(t.id)} style={{ ...resetBtnStyle, display: 'flex', alignItems: 'flex-start', gap: 9, cursor: 'pointer' }}>
                <div style={{ width: 18, height: 18, borderRadius: 6, marginTop: 1, flexShrink: 0, border: `2px solid ${t.done ? '#1F9C90' : '#D7E4E1'}`, background: t.done ? '#1F9C90' : 'transparent' }}></div>
                <span style={{ fontSize: 13, lineHeight: 1.4, color: t.done ? '#9CA8A6' : '#374151', textDecoration: t.done ? 'line-through' : 'none' }}>{t.label}</span>
              </button>
            ))}
          </div>
        </div>

        <div style={{ ...cardStyle, display: 'flex', flexDirection: 'column' }}>
          <div style={{ fontFamily: "'Poppins',sans-serif", fontWeight: 700, fontSize: 14, color: '#16413C', marginBottom: 14 }}>Precisión diaria</div>
          <HistoryChart data={historyPoints(history)} />
        </div>
      </div>
    </div>
  );
}
