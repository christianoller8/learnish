import { IconDashboard, IconTeoria, IconPractica, IconSimulacros, IconProgreso, IconPruebas } from './Icons.jsx';
import { NavButton } from './shared.jsx';
import { SECTIONS, SECTION_NAV } from '../data/content.js';

const ICONS = {
  [SECTIONS.DASHBOARD]: IconDashboard,
  [SECTIONS.TEORIA]: IconTeoria,
  [SECTIONS.PRACTICA]: IconPractica,
  [SECTIONS.SIMULACROS]: IconSimulacros,
  [SECTIONS.PROGRESO]: IconProgreso,
  [SECTIONS.PRUEBAS]: IconPruebas,
};

export default function Sidebar({ activeSection, setSection, daysLeft, examLabel }) {
  return (
    <div style={{ width: 250, flexShrink: 0, background: '#FFFFFF', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', padding: '26px 18px', boxShadow: '2px 0 24px rgba(15,23,42,0.04)', position: 'sticky', top: 0, height: '100vh' }}>
      <div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '0 8px 28px 8px' }}>
          <div style={{ width: 38, height: 38, borderRadius: 12, background: 'linear-gradient(135deg,#1F9C90,#2BB3A3)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
            <div style={{ width: 14, height: 14, borderRadius: '50%', background: '#FFC542' }}></div>
          </div>
          <div style={{ fontFamily: "'Poppins',sans-serif", fontWeight: 700, fontSize: 16, color: '#16413C', lineHeight: 1.15 }}>
            B2 First<br /><span style={{ fontWeight: 500, fontSize: 11, color: '#7A9490' }}>Study Coach</span>
          </div>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          {SECTION_NAV.map(sec => {
            const Ico = ICONS[sec.id];
            return <NavButton key={sec.id} active={activeSection === sec.id} onClick={() => setSection(sec.id)} icon={<Ico />} label={sec.label} />;
          })}
        </div>
      </div>
      <div style={{ background: '#EAF6F4', borderRadius: 16, padding: 14, display: 'flex', flexDirection: 'column', gap: 2 }}>
        <span style={{ fontSize: 11, color: '#3E827A', fontWeight: 600 }}>Examen FCE</span>
        <span style={{ fontFamily: "'Poppins',sans-serif", fontWeight: 700, fontSize: 20, color: '#16413C' }}>{daysLeft === null ? '—' : daysLeft < 0 ? 'Ya pasó' : daysLeft + ' días'}</span>
        <span style={{ fontSize: 11, color: '#7A9490' }}>{examLabel || 'Sin fecha'}</span>
      </div>
    </div>
  );
}
