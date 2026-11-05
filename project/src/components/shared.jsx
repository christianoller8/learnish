import { TEAL } from '../data/content.js';

export const cardStyle = { background: '#FFFFFF', borderRadius: 20, padding: 20 };
export const h1Style = { fontFamily: "'Poppins',sans-serif", fontWeight: 700, fontSize: 24, margin: '0 0 4px 0', color: '#16413C' };
export const subStyle = { margin: '0 0 22px 0', color: '#7A9490', fontSize: 14 };
export const backBtnStyle = { border: 'none', background: 'none', color: '#3E827A', fontWeight: 600, fontSize: 13, cursor: 'pointer', padding: '0 0 14px 0' };

// Resets native <button> look so a clickable card/row keeps the exact visuals of the old <div>.
export const resetBtnStyle = { border: 'none', background: 'none', padding: 0, margin: 0, font: 'inherit', color: 'inherit', textAlign: 'left', width: '100%' };

export function NavButton({ active, onClick, icon, label }) {
  return (
    <button onClick={onClick} aria-current={active ? 'page' : undefined} style={{
      display: 'flex', alignItems: 'center', gap: 11, padding: '11px 14px', borderRadius: 14,
      border: 'none', background: active ? TEAL : 'none', color: active ? '#FFFFFF' : '#516663',
      fontFamily: 'Inter,sans-serif', fontWeight: 600, fontSize: 13.5, cursor: 'pointer', textAlign: 'left', width: '100%',
    }}>
      {icon}<span>{label}</span>
    </button>
  );
}

export function SkillRing({ label, pct, color }) {
  return (
    <div style={{ background: '#FFFFFF', borderRadius: 20, padding: 18, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10 }}>
      <div style={{ position: 'relative', width: 76, height: 76, borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', background: `conic-gradient(${color} ${pct * 3.6}deg, #EAF0EE 0deg)` }}>
        <div style={{ width: 58, height: 58, borderRadius: '50%', background: '#FFFFFF', display: 'flex', alignItems: 'center', justifyContent: 'center', fontFamily: "'Poppins',sans-serif", fontWeight: 700, fontSize: 15, color: '#1F2937' }}>{pct}%</div>
      </div>
      <div style={{ fontSize: 12.5, fontWeight: 600, color: '#374151', textAlign: 'center' }}>{label}</div>
    </div>
  );
}

// `data` = [{ date: 'YYYY-MM-DD', pct, total }] (see historyPoints); one bar per study day with graded answers.
export function HistoryChart({ data, big }) {
  const points = (data || []).slice(big ? -14 : -8);
  if (points.length === 0) {
    return (
      <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: big ? 150 : 120, textAlign: 'center', fontSize: 13, color: '#9CA8A6', padding: '0 12px' }}>
        Aún no hay datos. Completa ejercicios en Práctica y verás aquí tu precisión diaria.
      </div>
    );
  }
  return (
    <div style={{ display: 'flex', alignItems: 'stretch', gap: big ? 10 : 8, height: big ? 150 : 120 }}>
      {points.map((p, i) => (
        <div key={p.date} title={p.pct + '% · ' + p.total + ' respuestas'} style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6 }}>
          <div style={{ flex: 1, width: '100%', display: 'flex', alignItems: 'flex-end' }}>
            <div style={{ width: '100%', borderRadius: '6px 6px 0 0', height: Math.max(6, p.pct) + '%', background: (i === points.length - 1) ? TEAL : '#CFEFEA' }}></div>
          </div>
          <span style={{ fontSize: big ? 10.5 : 10, color: '#9CA8A6' }}>{p.date.slice(8, 10) + '/' + p.date.slice(5, 7)}</span>
        </div>
      ))}
    </div>
  );
}

export function ProgressBarRow({ label, pct, color, detail }) {
  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12.5, marginBottom: 6 }}>
        <span style={{ fontWeight: 600, color: '#374151' }}>{label}</span>
        <span style={{ color: '#7A9490' }}>{pct}% · {detail}</span>
      </div>
      <div style={{ width: '100%', height: 10, borderRadius: 999, background: '#EEF3F2', overflow: 'hidden' }}>
        <div style={{ height: '100%', borderRadius: 999, width: pct + '%', background: color }}></div>
      </div>
    </div>
  );
}
