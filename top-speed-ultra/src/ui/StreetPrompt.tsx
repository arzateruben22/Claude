// The street prompts: the exit to Anaheim's streets ahead, the way back to the freeway, Park at a venue. One key in the
// top cluster (owner, 2026-12-24, on the big box over the wheel: "make the back to freeway button etc disappear after a
// few seconds or make it look more organized"). It opens in full for OPEN_MS, then its words slide into the round key that
// was their right end all along: the freeway's own shield, an exit arrow, a P. One tap does it, open or folded: the route
// starts (and the key makes room for Auto-drive's), or the car parks.
//
// `seen` holds the id of the last prompt shown to its end, so a pause, a venue on the way or a dropped route brings the
// key back folded; App.tsx clears it when the prompt is news again (a new drive, the streets left behind). Park has
// none: it only shows at a crawl or stopped at the place itself, and says so each time.
import { useEffect, useRef, useState, type CSSProperties, type MutableRefObject } from 'react';
import { Ico } from './Icons';

const OPEN_MS = 5000;
const LATE_MS = 900;   // the finger already on its way when it folds: the place where it stood open takes that tap too

export function StreetPrompt({ id, kind, sub, label, seen, onPress }: { id: string; kind: 'exit' | 'entrance' | 'park'; sub: string; label: string; seen?: MutableRefObject<string>; onPress: () => void }) {
  const [open, setOpen] = useState(seen?.current !== id);
  const [held, setHeld] = useState(false);   // a finger is on it: it waits, or the fold would take the words from under half a tap
  const [late, setLate] = useState<CSSProperties | null>(null);
  const key = useRef<HTMLButtonElement>(null), hold = () => setHeld(true), free = () => setHeld(false);
  useEffect(() => {
    if (!open || held) return;
    const t = setTimeout(() => {
      const r = key.current?.getBoundingClientRect(), o = key.current?.offsetParent?.getBoundingClientRect();
      if (r && o) setLate({ left: r.left - o.left, top: r.top - o.top, width: r.width, height: r.height });
      if (seen) seen.current = id;
      setOpen(false);
    }, OPEN_MS);
    return () => clearTimeout(t);
  }, [open, held, id, seen]);
  useEffect(() => {
    if (!late) return;
    const t = setTimeout(() => setLate(null), LATE_MS);
    return () => clearTimeout(t);
  }, [late]);
  const road = kind === 'entrance' ? /^(I|CA)-(\d+)/.exec(label) : null;
  return (<>
    {late && <span className="vp-late" style={late} aria-hidden="true" onClick={onPress} />}
    <button ref={key} type="button" className={'venue-prompt' + (kind === 'park' ? '' : ' street-prompt ' + kind)} data-folded={open ? undefined : ''} onClick={onPress}
      onPointerDown={hold} onPointerUp={free} onPointerCancel={free} onPointerLeave={free} aria-label={`${sub}${kind === 'park' ? '' : ':'} ${label}`}>
      <span className="vp-text"><small>{sub}</small><b>{label}</b></span>
      <span className="vp-key" aria-hidden="true">
        {road ? <i className={'shield ' + (road[1] === 'I' ? 'i' : 'ca')}>{road[2]}</i> : <Ico name={kind === 'park' ? 'park' : kind === 'exit' ? 'exit' : 'road'} />}
      </span>
    </button>
  </>);
}
