import { lazy, Suspense, useRef, useState } from 'react';
import type { Game } from '../game/Game';
import { bestGhost, encodeGhost, ghostTime, GHOST_LIMIT, parseGhost, type Ghost } from '../game/ghostFile';
import { MILE_CAR, MILE_START } from '../game/mileRun';
import { shareFile } from './runCard';
import { SHOW_COMING_SOON } from '../platform';
import { DriverCard } from './DriverCard';
import { CITY_STARTS } from '../game/settings';
import './club.css';
import { LOT57_NAME, LOT57_START } from '../game/venue-names';

// Eliminate the entire test client (including its filter import) from regular builds.
const PrivateClub = import.meta.env.VITE_CLUB_ROOMS === 'true' &&
  import.meta.env.VITE_PUBLIC_BUILD !== 'true' && import.meta.env.VITE_IOS_APP !== 'true' &&
  import.meta.env.VITE_PAYMENTS_LIVE !== 'true' ? lazy(()=>import('./PrivateClub')) : null;

const lot = CITY_STARTS.find(s=>s.label === LOT57_START);

export type ClubDrive = { start: string; ghost?: Ghost | null };
export type ClubProps = { game: Game; drive: (trip: ClubDrive) => void };

export function Club({game, drive}: ClubProps) {
  const input = useRef<HTMLInputElement>(null);
  const [best] = useState(bestGhost), [friend, setFriend] = useState<Ghost | null>(null);
  const [note, say] = useState(''), [busy, setBusy] = useState(false);
  const gt = game.carId === MILE_CAR;
  const read = async (file: File) => {
    setFriend(null); setBusy(true);
    try {
      const run = file.size <= GHOST_LIMIT && parseGhost(await file.text());
      if (!run) { say('Choose an OC Ultra mile ghost under 32 KB.'); return; }
      setFriend(run); say('Friend loaded until Main menu.');
    } catch { say('Could not read this file.'); } finally { setBusy(false); }
  };
  const share = async () => {
    if (!best) return;
    setBusy(true);
    try {
      const file = new File([encodeGhost(best)], 'oc-ultra-mile.json', { type: 'application/json' });
      say(({shared:'Ghost shared.',saved:'Ghost saved.',failed:'Could not save.',declined:'Cancelled.'})[await shareFile(file)]);
    } catch { say('Could not share this ghost.'); } finally { setBusy(false); }
  };
  return <section className="club" aria-label="Driver club">
    <DriverCard game={game}/>
    <div className="mile">
      <h3>The 405 mile</h3>
      <p>Start from rest in the Rossini GT. Stay on I-405 North for one mile in under two minutes. Auto-drive, a reset or an exit ends the attempt.</p>
      <p>Free Drive · Unranked · Your traffic and weather</p>
      <p className="mile-times">Personal best <b>{best ? ghostTime(best.ms) : '—'}</b></p>
      {friend && <p className="mile-times">Friend <b>{ghostTime(friend.ms)}</b></p>}
      <button type="button" className="club-go" disabled={!gt || busy} onClick={()=>drive({start:MILE_START, get ghost() { return friend ?? bestGhost(); }})}>
        {friend ? 'Race friend' : best ? 'Race ghost' : 'Run the mile'}
      </button>
      {!gt && <p>Choose the Rossini GT in the garage to start.</p>}
      <div className="club-actions">
        <input ref={input} hidden type="file" accept=".json,application/json" onChange={(e)=>{
          const file = e.target.files?.[0]; e.target.value = ''; if (file) void read(file);
        }}/>
        <button type="button" disabled={busy} onClick={()=>input.current?.click()}>Load ghost</button>
        <button type="button" disabled={busy || !best} onClick={share}>Share best</button>
      </div>
      {friend && <button type="button" onClick={()=>{ setFriend(null); say('Friend removed.'); }}>Remove friend ghost</button>}
      <p role="status">{note || 'Share a time and racing line only. Imported ghosts never replace your best.'}</p>
    </div>
    {lot && <div className="club-lot">
      <h3>Platinum Triangle</h3>
      <p>Start a solo drive in the {LOT57_NAME} parking aisle. Park for a club photo.</p>
      <button type="button" onClick={()=>drive({start:lot.label})}>Drive at {LOT57_NAME}</button>
    </div>}
    {PrivateClub && location.hostname === '127.0.0.1' && location.protocol === 'http:' &&
      <Suspense fallback={null}><PrivateClub/></Suspense>}
    {SHOW_COMING_SOON && <div className="club-roadmap">
      <h3>Coming soon</h3>
      <p>Friends, shared leaderboards and live meet-ups. For now, club runs are solo.</p>
    </div>}
  </section>;
}
