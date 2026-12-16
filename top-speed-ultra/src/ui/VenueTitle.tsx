// Vega & Vinnie's title screen (owner, 2026-12-15 ~11:20 PM PT, with a screenshot of the venue's loading screen: "Make
// that the new menu for Vega and vinnies"; chosen: the Vega & Vinnie's link's start screen). The direct link (?venue=
// stoppage, or the build made with VITE_START_VENUE=stoppage) opens on the loading screen's art and title with a
// "Go inside" button, in place of the game's menu flashing by; the tap goes to the door (Game.jumpToVenue) and its
// loading screen picks up the same art. The art is the venue's own (venues/sportsbar/vv-loading-bg.webp); the OC mark
// is traced from src/preview/oc-mark.ts, as on the loading screen.
// (owner, 2026-12-16, with the art of PR #44: "This should be the new screen like the Roblox. Characters in the back and
// loading bar") No button now: the screen loads like a game's splash, one bar from 0 to 100%. The game boots, then
// drives to the door (Game.jumpToVenue with a handoff), and the bar's own loading screen, the same look, picks the bar
// up where this one stops (HANDOFF below) with no black fade between.
import bg from '../onfoot/venues/sportsbar/vv-loading-ultra.webp';
import { OC_MARK, OC_MARK_BOX } from '../preview/oc-mark';
import './venueTitle.css';

const B = OC_MARK_BOX;
const MARK_D = OC_MARK.map((r) => { let s = `M${r[0]} ${r[1]}`; for (let i = 2; i < r.length; i += 2) s += `L${r[i]} ${r[i + 1]}`; return s + 'Z'; }).join('');

/** where this screen's bar stops and the venue's loading screen carries on (Game.jumpToVenue handoff.from) */
export const HANDOFF = 0.14;

export function VenueTitle({ progress, text }: { progress: number; text: string }) {
  const pct = Math.round(Math.max(0, Math.min(1, progress)) * 100);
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
        <div className="vvt-row"><span data-vv-status>{text}</span><span data-vv-pct>{pct}%</span></div>
        <p className="vvt-note">Our own fictional sports bar. The people and the matches are simulated.</p>
      </div>
    </div>
  );
}
