// Vega & Vinnie's title screen (owner, 2026-12-15 ~11:20 PM PT, with a screenshot of the venue's loading screen: "Make
// that the new menu for Vega and vinnies"; chosen: the Vega & Vinnie's link's start screen). The direct link (?venue=
// stoppage, or the build made with VITE_START_VENUE=stoppage) opens on the loading screen's art and title with a
// "Go inside" button, in place of the game's menu flashing by; the tap goes to the door (Game.jumpToVenue) and its
// loading screen picks up the same art. The art is the venue's own (venues/sportsbar/vv-loading-bg.webp); the OC mark
// is traced from src/preview/oc-mark.ts, as on the loading screen.
import bg from '../onfoot/venues/sportsbar/vv-loading-bg.webp';
import { OC_MARK, OC_MARK_BOX } from '../preview/oc-mark';
import './venueTitle.css';

const B = OC_MARK_BOX;
const MARK_D = OC_MARK.map((r) => { let s = `M${r[0]} ${r[1]}`; for (let i = 2; i < r.length; i += 2) s += `L${r[i]} ${r[i + 1]}`; return s + 'Z'; }).join('');

export function VenueTitle({ ready, onGo }: { ready: boolean; onGo: () => void }) {
  return (
    <div className="vvt" role="dialog" aria-modal="true" aria-labelledby="vvtTitle" data-vv-title>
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
        <button type="button" className="vvt-go" data-vv-go disabled={!ready} onClick={onGo} autoFocus>
          <b aria-hidden="true" /><b aria-hidden="true" />{ready ? 'Go inside' : 'Loading…'}
        </button>
        <p className="vvt-note">Our own fictional sports bar. The people and the matches are simulated.</p>
      </div>
    </div>
  );
}
