import { useState } from 'react';
import { ALIASES, CLUBS, COLOURS, clubProfile, raceAlias, saveClub, type ClubProfile } from '../game/clubProfile';
import { ACHIEVEMENTS } from '../game/profile';
import type { Game } from '../game/Game';
import { founderBadge, loadMark, shareImage } from './runCard';
import { has } from '../store/entitlements';

const FOUNDER = 'badge-founder-26';                  // (the Founders Package's badge, on the card and on the picture you share)

async function card(p: ClubProfile, car: string, badges: string[]) {
  const c = document.createElement('canvas'), mark = await loadMark();
  c.width = 1080; c.height = 720;
  const g = c.getContext('2d')!, accent = COLOURS[p.colour].hex;
  const bg = g.createLinearGradient(0, 0, 1080, 720);
  bg.addColorStop(0, '#1e314a'); bg.addColorStop(.7, '#080e19');
  g.fillStyle = bg; g.fillRect(0, 0, 1080, 720);
  g.fillStyle = accent; g.fillRect(0, 0, 1080, 14);
  const text = (s: string, y: number, size: number, colour = '#eff7ff') => {
    g.fillStyle = colour; g.font = 'italic 800 ' + size + 'px sans-serif'; g.fillText(s, 62, y, 940);
  };
  if (mark) g.drawImage(mark, 60, 64, 240, 85.5); else text('OC ULTRA', 136, 58);
  g.textAlign = 'right'; g.font = '700 30px sans-serif'; g.fillStyle = accent;
  g.fillText('OC ULTRA    /    DRIVER CARD', 1018, 124); g.textAlign = 'left';
  if (has(FOUNDER)) founderBadge(g, 1018, 168);
  text(CLUBS[p.crew].name.toUpperCase(), 250, 36, accent);
  text(raceAlias(p), 364, 104); text(car, 460, 54);
  g.fillStyle = '#425066'; g.fillRect(62, 536, 956, 2);
  text('DRIVING BADGES', 592, 26, accent);
  text(badges.join('    /    ') || 'Rookie', 654, 36);
  return shareImage(c, 'oc-ultra-driver.png');
}

export function DriverCard({game}: {game: Game}) {
  const [p, set] = useState(clubProfile), [note, say] = useState('');
  const car = game.carName;
  const badges = ACHIEVEMENTS.filter(a=>game.profile.p.achievements.includes(a.id)).map(a=>a.name).slice(0,3);
  const change = (patch: Partial<ClubProfile>) => {
    const next = { ...p, ...patch };
    set(next); say(saveClub(next) ? '' : 'Storage unavailable. This change only lasts while the panel is open.');
  };
  const share = async () => {
    try { say(({shared:'Driver card shared.', saved:'Driver card saved.', declined:'Cancelled.', failed:'Could not save.'})[await card(p, car, badges)]); }
    catch { say('Could not share this card.'); }
  };
  return <div className="driver-card">
    <header style={{color:COLOURS[p.colour].hex}}>
      <small>{CLUBS[p.crew].name} · Driver card</small>
      <h3>{raceAlias(p)}</h3>
      <strong>{car}</strong>
      {has(FOUNDER) && <em className="driver-founder">Founder ’26</em>}
      <span>{badges.length ? badges.join(' · ') : 'Earn driving badges in Profile'}</span>
    </header>
    <div className="club-actions">
      <label>Race alias<select value={p.alias} onChange={e=>change({alias:+e.target.value})}>
        {ALIASES.map((a,i)=><option key={a} value={i}>{a}</option>)}
      </select></label>
      <label>Club &amp; tag<select value={p.crew} onChange={e=>change({crew:+e.target.value})}>
        {CLUBS.map((c,i)=><option key={c.name} value={i}>{c.tag ? '['+c.tag+'] ' : ''}{c.name}</option>)}
      </select></label>
    </div>
    <div className="club-colours" role="group" aria-label="Crew colour">
      {COLOURS.map((c,i)=><button type="button" key={c.hex} aria-pressed={p.colour===i} aria-label={c.name}
        style={{color:c.hex}} onClick={()=>change({colour:i})}><i/></button>)}
    </div>
    <button type="button" onClick={share}>Share driver card</button>
    <p role="status">{note || 'Club choices stay on this device. Cards use your race alias. Your profile name stays private.'}</p>
  </div>;
}
