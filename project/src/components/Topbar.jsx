import { IconFlame } from './Icons.jsx';

export default function Topbar({ streak }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 16, padding: '22px 34px' }}>
      <div style={{ flex: 1, position: 'relative', maxWidth: 360 }}>
        <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#9CA8A6" strokeWidth="2" style={{ position: 'absolute', left: 14, top: 11 }}><circle cx="11" cy="11" r="7" /><path d="m21 21-4.3-4.3" /></svg>
        <input disabled aria-label="Buscar (próximamente)" title="La búsqueda estará disponible próximamente" placeholder="Búsqueda próximamente" style={{ cursor: 'not-allowed', width: '100%', padding: '10px 14px 10px 38px', borderRadius: 999, border: '1px solid #E7EEEC', background: '#FFFFFF', fontSize: 13, outline: 'none', color: '#1F2937' }} />
      </div>
      <div style={{ flex: 1 }}></div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, background: '#FFFFFF', border: '1px solid #E7EEEC', borderRadius: 999, padding: '6px 14px 6px 6px' }}>
        <div style={{ width: 30, height: 30, borderRadius: '50%', background: 'linear-gradient(135deg,#FF7A7A,#FFC542)', flexShrink: 0 }}></div>
        <div style={{ lineHeight: 1.1 }}>
          <div style={{ fontSize: 12.5, fontWeight: 600, color: '#1F2937' }}>Tú</div>
          <div style={{ fontSize: 11, color: '#93B0AB', display: 'flex', alignItems: 'center', gap: 3 }}>
            <IconFlame /> {streak} días
          </div>
        </div>
      </div>
    </div>
  );
}
