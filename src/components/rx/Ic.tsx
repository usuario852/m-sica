/** Íconos de trazo (24×24). */
const S = (p: React.ReactNode, fill = false) => function Icon({ size }: { size?: number }) {
  return <svg className="ic" viewBox="0 0 24 24" width={size} height={size} aria-hidden="true" style={fill ? { fill: "currentColor" } : undefined}>{p}</svg>;
};
export const Ic = {
  sliders: S(<><path d="M4 7h10M18 7h2M4 17h4M12 17h8" /><circle cx="16" cy="7" r="2.2" /><circle cx="10" cy="17" r="2.2" /></>),
  grid: S(<><rect x="4" y="4" width="7" height="7" rx="1" /><rect x="13" y="4" width="7" height="7" rx="1" /><rect x="4" y="13" width="7" height="7" rx="1" /><rect x="13" y="13" width="7" height="7" rx="1" /></>),
  list: S(<><path d="M9 6h11M9 12h11M9 18h11" /><circle cx="4.5" cy="6" r="1" /><circle cx="4.5" cy="12" r="1" /><circle cx="4.5" cy="18" r="1" /></>),
  headph: S(<><path d="M4 15v-3a8 8 0 0 1 16 0v3" /><rect x="3" y="14" width="5" height="7" rx="2" /><rect x="16" y="14" width="5" height="7" rx="2" /></>),
  play: S(<path d="M7 5l12 7-12 7z" fill="currentColor" />),
  pause: S(<path d="M8 5v14M16 5v14" strokeWidth="3" />),
  arrow: S(<path d="M5 12h14M13 6l6 6-6 6" />),
  back: S(<path d="M15 5l-7 7 7 7" />),
  x: S(<path d="M6 6l12 12M18 6L6 18" />),
  grip: S(<path d="M5 9h14M5 15h14" />),
  chev: S(<path d="M9 5l7 7-7 7" />),
  up: S(<path d="M6 15l6-6 6 6" />),
  down: S(<path d="M6 9l6 6 6-6" />),
  check: S(<path d="M5 12.5l4.5 4.5L19 7.5" />),
  search: S(<><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></>),
  gear: S(<><path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z" /><circle cx="12" cy="12" r="3" /></>),
};
