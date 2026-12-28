// The Garage's line icons, 24 x 24, in the current colour (the menu's own set is menu/icons.tsx).
export type GxIcon = 'check' | 'chev' | 'lock' | 'replay' | 'play' | 'doors' | 'turn' | 'close';
const PATHS: Record<GxIcon, JSX.Element> = {
  check: <path d="m5 12.5 4.6 4.5L19 7.5" />,
  chev: <path d="m9 5 7 7-7 7" />,
  lock: <><rect x="5" y="10.5" width="14" height="10" rx="2" /><path d="M8.5 10.5v-3a3.5 3.5 0 0 1 7 0v3M12 14.5V17" /></>,
  replay: <><path d="M4.5 12a7.5 7.5 0 1 0 2.6-5.7" /><path d="M4 4.5v4.2h4.2" /></>,
  play: <path d="M8 5.5v13L18.5 12z" fill="currentColor" />,
  doors: <path d="M12 20V9M12 9 5 3.5 7.5 14M12 9l7-5.5L16.5 14M7.5 20h9" />,
  turn: <><path d="M4 12c0-2.5 3.6-4.5 8-4.5s8 2 8 4.5-3.6 4.5-8 4.5" /><path d="m14.5 13.5-3 3 3 3" /></>,
  close: <path d="M6 6l12 12M18 6 6 18" />,
};
export function GxIco({ name, size = 16, w = 2 }: { name: GxIcon; size?: number; w?: number }) {
  return <svg viewBox="0 0 24 24" width={size} height={size} style={{ width: size, height: size }} fill="none" stroke="currentColor" strokeWidth={w} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{PATHS[name]}</svg>;
}
