// Direct links have one title. Its last segment reads the venue's own build
// stages while the walking page is inert behind the live Anaheim lot.
import { useLayoutEffect, useState } from 'react';
import { flushSync } from 'react-dom';
import { LOT57_NAME } from '../game/venue-names';
import { LoadingScreen } from './LoadingScreen';
import bg from '../onfoot/venues/sportsbar/vv-loading-ultra.webp';
import { OC_MARK, OC_MARK_BOX } from '../preview/oc-mark';
import './venueTitle.css';

const B = OC_MARK_BOX;
const MARK_D = OC_MARK.map((r) => { let s = `M${r[0]} ${r[1]}`; for (let i = 2; i < r.length; i += 2) s += `L${r[i]} ${r[i + 1]}`; return s + 'Z'; }).join('');

/** Portion owned by freeway boot and the drive to the parking aisle. */
export const HANDOFF = 0.14;

export function VenueTitle({ progress, text, taproom }: { progress: number; text: string; taproom: boolean }) {
  const [stage, setStage] = useState({ pct: 0, label: '' });
  useLayoutEffect(() => {
    let frame = 0, high = 0;
    const follow = () => {
      const load = document.querySelector('#onfoot-host #loading');
      if (load) {
        // The cantina already includes loadFrom. The taproom reports 0–100
        // in its fill width, so map it onto the remaining share once.
        const source = taproom ? load.querySelector<HTMLElement>('#bar i')?.style.width : load.querySelector('#pct')?.textContent;
        const measured = parseInt(source || '', 10);
        const pct = Math.min(99, taproom ? Math.round(100 * HANDOFF + (1 - HANDOFF) * measured) : measured);
        if (pct > high) {
          high = pct;
          const label = load.querySelector('#status')?.textContent ?? '';
          // Commit within the tick that observed the work. React must not
          // defer the last measured stage until after the first lot render.
          flushSync(() => setStage({ pct, label }));
        }
      }
      frame = requestAnimationFrame(follow);
    };
    frame = requestAnimationFrame(follow);
    return () => cancelAnimationFrame(frame);
  }, [taproom]);
  const pct = Math.max(stage.pct, Math.min(99, Math.round(progress * 100)));
  if (taproom) return <LoadingScreen leaving={false} progress={pct / 100} text={LOT57_NAME + ' · ' + (stage.label || 'Preparing the lot…')} />;
  return (
    <div className="vvt" role="status" aria-live="polite" aria-labelledby="vvtTitle" data-vv-title>
      <div className="vvt-art" aria-hidden="true" style={{ backgroundImage: `url("${bg}")` }} />
      <div className="vvt-mark" aria-hidden="true">
        <svg viewBox={`${B.x0} ${B.y0} ${B.x1 - B.x0} ${B.y1 - B.y0}`}>
          <defs><linearGradient id="vvtChrome" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#ffffff" /><stop offset=".46" stopColor="#d9dee5" /><stop offset=".54" stopColor="#8d96a2" /><stop offset="1" stopColor="#eef1f5" /></linearGradient></defs>
          <path d={MARK_D} fill="url(#vvtChrome)" fillRule="nonzero" />
        </svg>
        <span>ULTRA</span>
      </div>
      <div className="vvt-foot">
        <p className="vvt-where">South Claudina Way · Anaheim</p>
        <h1 id="vvtTitle">VEGA &amp; VINNIE&#39;S<small>Sports Bar &amp; Cantina · Patio · Games</small></h1>
        <div className="vvt-bar" role="progressbar" aria-label="Loading Vega &amp; Vinnie's" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct} data-vv-bar>
          <b /><b /><span className="vvt-track"><i style={{ width: `${pct}%` }} /></span>
        </div>
        <div className="vvt-row"><span data-vv-status>{stage.label || text}</span><span data-vv-pct>{pct}%</span></div>
        <p className="vvt-note">Our own fictional sports bar. The people and the matches are simulated.</p>
      </div>
    </div>
  );
}
