// Line icons for the rail and the drive HUD, drawn here as inline SVG (no icon font, no image): 24 px, a 1.6 px
// stroke in the current colour. Every one is decoration beside a text label, so it is hidden from screen readers.
const P: Record<string, JSX.Element> = {
  drive: <><circle cx="12" cy="12" r="9" /><circle cx="12" cy="12" r="2.6" /><path d="M3.3 10.6c3 1.2 14.4 1.2 17.4 0M12 14.6V21M9.8 13.6 4.6 17.8M14.2 13.6l5.2 4.2" /></>,
  map: <><path d="m3 6 5.5-2.2L14.5 6 21 3.8V18l-6.5 2.2L8.5 18 3 20.2z" /><path d="M8.5 3.8V18M14.5 6v14.2" /></>,
  garage: <><path d="M3 10.2 12 4l9 6.2V20H3z" /><path d="M7 20v-7h10v7M7 16h10" /></>,
  driver: <><circle cx="12" cy="8" r="3.6" /><path d="M4.5 20c.8-4 3.8-6 7.5-6s6.7 2 7.5 6" /></>,
  career: <><path d="M4 20V11M10 20V5M16 20v-9M22 20H2" /></>,
  bests: <><path d="M7 4h10v5a5 5 0 0 1-10 0z" /><path d="M7 6H4a3 3 0 0 0 3 4M17 6h3a3 3 0 0 1-3 4M12 14v3M8.5 20h7M9.5 17h5" /></>,
  online: <><circle cx="12" cy="12" r="9" /><path d="M3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18" /></>,
  settings: <><circle cx="12" cy="12" r="3" /><path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M5.3 5.3l2.1 2.1M16.6 16.6l2.1 2.1M5.3 18.7l2.1-2.1M16.6 7.4l2.1-2.1" /></>,
  camera: <><path d="M4 8h3.5l1.5-2.5h6L16.5 8H20v11H4z" /><circle cx="12" cy="13" r="3.2" /></>,
  radio: <><rect x="3" y="8" width="18" height="12" rx="2" /><circle cx="8.5" cy="14" r="2.5" /><path d="M14 12h4M14 16h4M7 8l10-4.5" /></>,
  nav: <><path d="m12 2.5 9.5 9.5-9.5 9.5L2.5 12z" /><path d="m9 13 3-3 3 3M12 10v6" /></>,
  pause: <><path d="M8 5v14M16 5v14" /></>,
  auto: <><circle cx="12" cy="12" r="8.5" /><circle cx="12" cy="12" r="2.2" /><path d="M3.6 10.4c2.6.9 5 1.3 6.3 1.3M20.4 10.4c-2.6.9-5 1.3-6.3 1.3M12 14.2v6.2" /><path d="M17.5 2.5l.6 1.4 1.4.6-1.4.6-.6 1.4-.6-1.4-1.4-.6 1.4-.6z" fill="currentColor" stroke="none" /></>,
  phone: <><rect x="7" y="2.5" width="10" height="19" rx="2" /><path d="M10.5 18.5h3" /></>,
  go: <><path d="M5 12h14M13 6l6 6-6 6" /></>,
  chat: <><path d="M4 5h16v11H9l-5 4z" /><path d="M8 9.5h8M8 12.5h5" /></>,
  home: <><path d="M3 11 12 4l9 7" /><path d="M5.5 9.3V20h13V9.3M10 20v-5.2h4V20" /></>,
  store: <><path d="M5 8h14l-1.2 12.5H6.2z" /><path d="M9 10.5V7a3 3 0 0 1 6 0v3.5" /></>,
  // the Retro HUD's keys (hud-neon.css): a road running away with its centre dashes (Clear Path), a stopwatch (Focus
  // Time), a tyre's tread (Locked In), an arc over a car (the hypercar's jump), a brake disc, speed lines (GAS) and a
  // circled P (the handbrake)
  road: <><path d="M9.2 4 5 20M14.8 4 19 20" /><path d="M12 4.5v2.5M12 10v3M12 16v3.5" /></>,
  exit: <><path d="M8 21V3.5" strokeDasharray="4 3" /><path d="M8 19.5c0-6 8.5-6 8.5-11.5V4M12.8 7.6l3.7-3.7 3.7 3.7" /></>,
  focus: <><circle cx="12" cy="13.5" r="7" /><path d="M12 13.5V9.6M10 2.8h4M12 2.8v3.7M18 6.6l1.3-1.3" /></>,
  grip: <><circle cx="12" cy="12" r="8.5" /><circle cx="12" cy="12" r="3.4" /><path d="M12 3.5v3.1M12 17.4v3.1M3.5 12h3.1M17.4 12h3.1M6 6l2.2 2.2M15.8 15.8 18 18M6 18l2.2-2.2M15.8 8.2 18 6" /></>,
  flame: <><path d="M12 2.8c.6 3.6 5.6 5.6 5.6 11a5.6 5.6 0 0 1-11.2 0c0-2.4 1.2-3.9 2.4-5 .2 1.6.9 2.4 1.7 2.7C10.2 8.3 10.7 5.3 12 2.8z" /><path d="M12 19.4a2.3 2.3 0 0 1-2.3-2.3c0-1.5 1.3-2.1 2.3-3.7 1 1.6 2.3 2.2 2.3 3.7A2.3 2.3 0 0 1 12 19.4z" /></>,
  loop: <><path d="M2.5 19.5h7.2c5 0 8.3-3.2 8.3-7.7a6 6 0 0 0-12 0c0 4.5 3.3 7.7 8.3 7.7h7.2" /></>,
  jump: <><path d="M4 14c2.5-7 13.5-7 16 0" /><path d="m17 11.6 3 2.4.6-3.7" /><path d="M5 19.5h14" /></>,
  disc: <><circle cx="12" cy="12" r="8.5" /><circle cx="12" cy="12" r="2.6" /><circle cx="12" cy="6.4" r=".7" /><circle cx="17.6" cy="12" r=".7" /><circle cx="12" cy="17.6" r=".7" /><circle cx="6.4" cy="12" r=".7" /><circle cx="16" cy="8" r=".7" /><circle cx="16" cy="16" r=".7" /><circle cx="8" cy="16" r=".7" /><circle cx="8" cy="8" r=".7" /></>,
  speed: <><path d="M9.5 4 5 20M14.5 4 10 20M19.5 4 15 20" /></>,
  park: <><circle cx="12" cy="12" r="9" /><path d="M9.8 16.8V7.2h3.1a2.8 2.8 0 0 1 0 5.6H9.8" /></>,
  lock: <><rect x="5" y="10.5" width="14" height="10" rx="2" /><path d="M8.5 10.5V7.5a3.5 3.5 0 0 1 7 0v3M12 14.5v2.5" /></>,
};
export function Ico({ name }: { name: keyof typeof P }) {
  return <svg className="ico" viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{P[name]}</svg>;
}
