// The menu's own line icons (look B, 2026-12-22), 24 x 24, drawn with the current colour; the active tab strokes with the
// neon gradient (#nx-g, NeonDefs).
export type NxIcon = 'race' | 'garage' | 'driver' | 'gem' | 'store' | 'more' | 'sliders' | 'info';
const PATHS: Record<NxIcon, JSX.Element> = {
  race: <path d="M6 21V4h12l-2.6 4.2L18 12.5H6" />,
  garage: <><path d="M3.5 20V9.6L12 4l8.5 5.6V20" /><path d="M7.5 20v-7.5h9V20M7.5 16h9" /></>,
  driver: <><circle cx="12" cy="8" r="4" /><path d="M4.8 20.5c.6-4 3.4-6 7.2-6s6.600 2 7.200 6" /></>,
  store: <><path d="M5 8h14l-1.200 12.500H6.200z" /><path d="M9 10.500V7a3 3 0 0 1 6 0v3.500" /></>,
  gem: <><path d="M7 4.500h10l4 5L12 20 3 9.500z" /><path d="M3 9.500h18M8.500 9.500 12 20l3.500-10.500M7 4.500l1.500 5L12 4.500l3.500 5 1.500-5" /></>,
  more: <><circle cx="5" cy="12" r="0.900" fill="currentColor" /><circle cx="12" cy="12" r="0.900" fill="currentColor" /><circle cx="19" cy="12" r="0.900" fill="currentColor" /></>,
  info: <><circle cx="12" cy="12" r="9" /><path d="M12 11v6M12 7.500h.01" /></>,
  sliders: <><path d="M4 8h8M18 8h2M4 16h2M12 16h8" /><circle cx="15" cy="8" r="2.600" /><circle cx="9" cy="16" r="2.600" /></>,
};
export function NxIco({ name }: { name: NxIcon }) {
  return <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{PATHS[name]}</svg>;
}
/** the gradients the icons and the rings use; once in the page, while the menu is up */
export function NeonDefs() {
  return <svg width="0" height="0" style={{ position: 'absolute' }} aria-hidden="true" focusable="false"><defs>
    <linearGradient id="nx-g" gradientUnits="userSpaceOnUse" x1="2" y1="4" x2="22" y2="20"><stop offset="0" stopColor="#2fe6ff" /><stop offset="0.500" stopColor="#8a63ff" /><stop offset="1" stopColor="#ff3fd0" /></linearGradient>
    <linearGradient id="nx-r1" gradientUnits="userSpaceOnUse" x1="8" y1="8" x2="68" y2="68"><stop offset="0" stopColor="#8a63ff" /><stop offset="1" stopColor="#6fb4ff" /></linearGradient>
    <linearGradient id="nx-r2" gradientUnits="userSpaceOnUse" x1="8" y1="8" x2="68" y2="68"><stop offset="0" stopColor="#ff3fd0" /><stop offset="1" stopColor="#a457ff" /></linearGradient>
  </defs></svg>;
}
