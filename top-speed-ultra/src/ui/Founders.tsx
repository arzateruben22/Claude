// The Founders Collection (owner's Founder Pack mockup, 2026-11-17 and 2026-11-30; owner-refs/images/founder-pack-*):
// five finishes, each with matching brake calipers, shown as five cards. Each card's picture is drawn here in SVG, a
// front wing, a wheel and its caliper in that finish's own colours: our own drawing, never a photograph of a car.
// Used by the garage's Paint tab (pick one: the car on the stage wears it) and by the store's Founders package card.
// Only founders.css styles it.
import { useEffect, useId, useRef } from 'react';
import type { CSSProperties } from 'react';
import type { Entitlement } from '../store/catalog';
import { FOUNDERS_COLLECTION } from '../store/locker';
import { drawPicture, freeCanvas, stagePixels } from '../game/carPictures';
import { chipOf } from './garage/chips';
import './founders.css';

const rgb = (hex: string) => { const n = parseInt(hex.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
const mix = (hex: string, to: number, k: number) => { const [r, g, b] = rgb(hex).map((c) => Math.round(c + (to - c) * k)); return `rgb(${r},${g},${b})`; };
/** how bright a colour reads (0 to 1): the highlight on a dark paint is stronger than on a pale one */
const luma = (hex: string) => { const [r, g, b] = rgb(hex); return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255; };

/** one finish's picture: a front wing over a wheel, the caliper in its matching colour */
export function FinishArt({ e }: { e: Entitlement }) {
  const id = useId().replace(/:/g, ''), p = chipOf(e.hex!), c = e.caliper!.hex, L = luma(p);
  const satin = e.finish === 'satin', pearl = e.finish === 'pearl', flake = e.finish === 'metallic' || pearl;
  // the wing's light: a satin finish spreads it wide and dim, a clear coat keeps it tight and bright
  const hi = satin ? 0.2 : pearl ? 0.5 : 0.62, top = mix(p, 255, satin ? 0.16 : pearl ? 0.3 : 0.28), low = mix(p, 0, pearl ? 0.3 : 0.62);
  const metal = !!e.caliper!.metal;
  return (
    <svg className="fc-art" viewBox="0 0 120 132" role="img" aria-label={`${e.name}: ${e.sub}, ${e.caliper!.name.toLowerCase()} calipers`} preserveAspectRatio="xMidYMid slice">
      <defs>
        <linearGradient id={id + 'b'} x1="0" y1="0" x2="0.55" y2="1">
          <stop offset="0" stopColor={top} /><stop offset="0.42" stopColor={p} /><stop offset="1" stopColor={low} />
        </linearGradient>
        <linearGradient id={id + 'h'} x1="0" y1="0" x2="1" y2="0.55">
          <stop offset="0" stopColor="#fff" stopOpacity="0" /><stop offset={satin ? 0.3 : 0.44} stopColor="#fff" stopOpacity="0" />
          <stop offset="0.52" stopColor={pearl ? '#dff0ff' : '#fff'} stopOpacity={hi * (L > 0.7 ? 0.9 : 1)} />
          <stop offset={satin ? 0.78 : 0.6} stopColor="#fff" stopOpacity="0" /><stop offset="1" stopColor="#fff" stopOpacity="0" />
        </linearGradient>
        <radialGradient id={id + 'w'} cx="0.5" cy="0.5" r="0.5">
          <stop offset="0" stopColor="#24272d" /><stop offset="0.62" stopColor="#101216" /><stop offset="1" stopColor="#050506" />
        </radialGradient>
        <linearGradient id={id + 'c'} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor={mix(c, 255, metal ? 0.45 : 0.28)} /><stop offset="0.5" stopColor={c} /><stop offset="1" stopColor={mix(c, 0, 0.42)} />
        </linearGradient>
        {flake && <filter id={id + 'f'} x="0" y="0" width="1" height="1"><feTurbulence type="fractalNoise" baseFrequency="1.9" numOctaves="1" seed="7" /><feColorMatrix values={`0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  0 0 0 ${pearl ? 0.9 : 1.5} ${pearl ? -0.62 : -0.86}`} /></filter>}
        <clipPath id={id + 'k'}><path d="M0 0H120V78C113 52 91 37 64 37C36 37 14 54 8 80L0 80Z" /></clipPath>
      </defs>
      <rect width="120" height="132" fill="#07080b" />
      {/* the wing: its paint, the light across its crown, the flake under the clear coat */}
      <g clipPath={`url(#${id}k)`}>
        <rect width="120" height="90" fill={`url(#${id}b)`} />
        {flake && <rect width="120" height="90" filter={`url(#${id}f)`} opacity={pearl ? 0.5 : 0.75} />}
        <rect width="120" height="90" fill={`url(#${id}h)`} />
        <path d="M-4 30C30 12 74 10 124 30" fill="none" stroke={pearl ? '#eaf6ff' : '#fff'} strokeOpacity={satin ? 0.1 : 0.34} strokeWidth={satin ? 5 : 1.4} />
      </g>
      {/* the arch's lip, the tyre, the rim, the disc and the caliper */}
      <path d="M8 80C14 54 36 37 64 37C91 37 113 52 120 78" fill="none" stroke="#000" strokeOpacity="0.55" strokeWidth="2.4" />
      <circle cx="64" cy="92" r="43" fill="#060607" />
      <circle cx="64" cy="92" r="43" fill="none" stroke="#1b1c20" strokeWidth="1" />
      <circle cx="64" cy="92" r="32.5" fill={`url(#${id}w)`} />
      <circle cx="64" cy="92" r="25" fill="#3b3e44" />
      <circle cx="64" cy="92" r="25" fill="none" stroke="#565a62" strokeWidth="0.7" strokeDasharray="0.9 2.6" />
      <circle cx="64" cy="92" r="20" fill="none" stroke="#2a2c31" strokeWidth="0.7" strokeDasharray="0.9 2.9" />
      {/* the caliper: over the disc's rear edge, behind the spokes */}
      <path d="M77.5 73.4A23 23 0 0 1 86.8 96" fill="none" stroke={`url(#${id}c)`} strokeWidth="10.5" strokeLinecap="round" />
      <path d="M79.8 72.2A25 25 0 0 1 89.2 94.5" fill="none" stroke="#fff" strokeOpacity={metal ? 0.5 : 0.28} strokeWidth="1" strokeLinecap="round" />
      {/* five twin spokes and the hub */}
      {[0, 72, 144, 216, 288].map((a) => (
        <g key={a} transform={`rotate(${a + 12} 64 92)`}>
          <path d="M61.2 92L58.6 61.5H62.4L64 86L65.6 61.5H69.4L66.8 92Z" fill="#17191d" stroke="#2e3138" strokeWidth="0.6" />
        </g>
      ))}
      <circle cx="64" cy="92" r="32.5" fill="none" stroke="#2c2f36" strokeWidth="2.2" />
      <circle cx="64" cy="92" r="6.4" fill="#0c0d10" stroke="#3a3d45" strokeWidth="0.8" />
      <rect y="112" width="120" height="20" fill="#07080b" opacity="0.55" />
    </svg>
  );
}

export interface FoundersProps {
  /** the finish on now (an entitlement id), or null */
  on?: string | null;
  /** does the player own this finish? (absent: a showcase, nothing to pick) */
  owned?: (id: string) => boolean;
  onPick?: (e: Entitlement) => void;
  /** a tap on a finish that isn't owned */
  onLocked?: (e: Entitlement) => void;
  /** the heading (the garage and the store word it differently) */
  title?: string;
}

/** the collection's heading and its five cards */
export function FoundersCollection({ on = null, owned, onPick, onLocked, title = 'The Founders Collection' }: FoundersProps) {
  const pickable = !!owned;
  return (
    <section className="fc" aria-label={title}>
      <header className="fc-head"><h4>{title}</h4><p>5 exclusive finishes <i aria-hidden="true">·</i> matching brake calipers</p></header>
      <div className="fc-row" role={pickable ? 'radiogroup' : 'list'} aria-label={pickable ? 'A Founders finish for this car' : undefined}>
        {FOUNDERS_COLLECTION.map((e) => {
          const have = owned?.(e.id) ?? false, sel = on === e.id;
          // the card's outline in the finish's own hue (a near-black paint takes its caliper's)
          const paint = chipOf(e.hex!), edge = luma(paint) < 0.12 ? e.caliper!.hex : paint, [er, eg, eb] = rgb(edge).map((c) => Math.round(c + (255 - c) * 0.22));
          const style = { '--fc-p': paint, '--fc-c': e.caliper!.hex, '--fc-edge': `rgb(${er},${eg},${eb})`, '--fc-edge-soft': `rgba(${er},${eg},${eb},0.5)` } as CSSProperties;
          const body = (<>
            <FinishArt e={e} />
            <span className="fc-name">{e.name}</span>
            <span className="fc-sub">{e.sub}</span>
            <span className="fc-cal"><i aria-hidden="true" />{e.caliper!.name} calipers</span>
            {pickable && !have && <span className="fc-lock" aria-hidden="true"><svg viewBox="0 0 16 16"><path d="M4.5 7V5a3.5 3.5 0 0 1 7 0v2M3.5 7h9v6.5h-9z" fill="none" stroke="currentColor" strokeWidth="1.5" /></svg></span>}
            {sel && <span className="fc-on" aria-hidden="true">On</span>}
          </>);
          return pickable
            ? <button key={e.id} type="button" role="radio" aria-checked={sel} data-finish={e.id} className={'fc-card' + (sel ? ' on' : '') + (have ? '' : ' locked')} style={style}
                aria-label={`${e.name}: ${e.sub}, ${e.caliper!.name.toLowerCase()} calipers${have ? '' : '. Comes with the Founders package'}`} onClick={() => (have ? onPick?.(e) : onLocked?.(e))}>{body}</button>
            : <div key={e.id} role="listitem" data-finish={e.id} className="fc-card show" style={style}>{body}</div>;
        })}
      </div>
      {(() => { const cur = FOUNDERS_COLLECTION.find((e) => e.id === on); return (
        pickable ? <p className="fc-detail" aria-live="polite">{cur ? <><b>{cur.name}</b> · {cur.sub!.toLowerCase()} · {cur.caliper!.name.toLowerCase()} calipers</> : 'Five finishes for every car, each with its own calipers.'}</p> : null
      ); })()}
    </section>
  );
}

/** the package's three other items, as tiles (our own line drawings) */
export function FounderPerks({ got }: { got?: (id: string) => boolean }) {
  const P: { id: string; name: string; note: string; icon: JSX.Element }[] = [
    { id: 'badge-founder-26', name: "Founder '26 badge", note: 'On your profile and run cards', icon: <svg viewBox="0 0 34 34" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true"><path d="M17 3.5l11 6.2v12.6L17 28.5 6 22.3V9.7z" /><path d="M17 7.4l7.6 4.3v8.6L17 24.6l-7.6-4.3v-8.6z" strokeOpacity="0.5" /><text x="17" y="19.6" textAnchor="middle" fontSize="8.4" fontWeight="800" fontStyle="italic" fill="currentColor" stroke="none">’26</text><path d="M8 27.5c3 2.4 6 3.2 9 3.2s6-0.8 9-3.2" strokeLinecap="round" /></svg> },
    { id: 'frame-founder-runcard', name: 'Founders run-card frame', note: 'A frame for your run cards', icon: <svg viewBox="0 0 34 34" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true"><path d="M7 8.5h20l3 3v11l-3 3H7l-3-3v-11z" /><path d="M9.5 11.5h15l2 2v7l-2 2h-15l-2-2v-7z" strokeOpacity="0.5" /><path d="M13 17h8" strokeLinecap="round" /></svg> },
    { id: 'roll-founders', name: 'Founders roll', note: 'Your name in the credits (optional)', icon: <svg viewBox="0 0 34 34" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true"><path d="M9 8h16a3 3 0 0 1 3 3v15H12a3 3 0 0 1-3-3z" /><path d="M9 8a3 3 0 0 0-3 3v2h3M12 26a3 3 0 0 0 3-3v-1h13" /><path d="M14 13.5h9M14 17.5h9" strokeLinecap="round" strokeOpacity="0.6" /></svg> },
  ];
  return (<>
    <h5 className="fp-perks-h">Additional Founder perks</h5>
    <ul className="fp-perks">{P.map((x) => <li key={x.id} data-perk={x.id} className={got?.(x.id) ? 'got' : ''}>{x.icon}<b>{x.name}</b><small>{x.note}</small></li>)}</ul>
  </>);
}

/**
 * The card's picture: the car you drive, on the showroom stage in Obsidian with its burnt copper calipers, as the
 * game itself renders it (never a photograph, never another maker's car). `still` asks the game for that frame (it
 * renders one car at a time and answers null until it has it), `seed` draws the empty showroom meanwhile, and
 * `onStill` calls back when a new picture is ready.
 */
export function FounderHero({ still, seed, onStill, label }: { still: () => HTMLImageElement | null; seed: (cv: HTMLCanvasElement) => void; onStill: (fn: () => void) => () => void; label: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const cv = ref.current; if (!cv) return;
    [cv.width, cv.height] = stagePixels(cv.clientWidth, cv.clientHeight);
    // (marked ready only once the picture is on it; its canvas memory handed back as the card goes: iOS counts it)
    const draw = () => { const s = still(), g = s && cv.getContext('2d'); if (!g || !drawPicture(g, s, cv.width, cv.height)) return false; cv.dataset.ready = '1'; return true; };
    let off = () => {};
    if (!draw()) { seed(cv); off = onStill(() => { if (draw()) off(); }); }
    return () => { off(); freeCanvas(cv); };
  }, []);
  return <figure className="fp-hero"><canvas ref={ref} role="img" aria-label={label} /><figcaption>Obsidian · burnt copper calipers</figcaption></figure>;
}
