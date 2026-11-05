export function Icon({ path, size, color }) {
  return (
    <svg width={size || 19} height={size || 19} viewBox="0 0 24 24" fill="none" stroke={color || 'currentColor'}
         strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      {path}
    </svg>
  );
}

export const IconDashboard = (p) => <Icon {...p} path={<><path d="M3 11.5 12 4l9 7.5" /><path d="M5 10v9a1 1 0 0 0 1 1h4v-6h4v6h4a1 1 0 0 0 1-1v-9" /></>} />;
export const IconTeoria = (p) => <Icon {...p} path={<><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20" /><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2Z" /></>} />;
export const IconPractica = (p) => <Icon {...p} path={<><path d="M12 20h9" /><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4Z" /></>} />;
export const IconSimulacros = (p) => <Icon {...p} path={<><circle cx="12" cy="13" r="8" /><path d="M12 9v4l2.5 2.5" /><path d="M9 2h6" /></>} />;
export const IconProgreso = (p) => <Icon {...p} path={<><path d="M3 3v18h18" /><rect x="7" y="12" width="3" height="6" rx="0.5" /><rect x="12.5" y="8" width="3" height="10" rx="0.5" /><rect x="18" y="5" width="3" height="13" rx="0.5" /></>} />;
export const IconPruebas = (p) => <Icon {...p} path={<><path d="M9 3h6" /><path d="M10 3v6l-5 8.5A1 1 0 0 0 5.9 19h12.2a1 1 0 0 0 .9-1.5L14 9V3" /><path d="M7.5 14h9" /></>} />;

export const IconFlame = ({ size }) => (
  <svg width={size || 11} height={size || 11} viewBox="0 0 24 24" fill="#FF9B4E" stroke="none">
    <path d="M12 2c1 4-3 5-3 9a3 3 0 0 0 6 0c1.5 1 2 3 2 4.5A5.5 5.5 0 0 1 11.5 22 6.5 6.5 0 0 1 5 15.5C5 10 12 7 12 2Z" />
  </svg>
);
