import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { Game } from '../game/Game';
import type { Settings } from '../game/settings';
import { paintForEdition, type CarDef } from '../game/cars';
import { board } from '../game/records';
import { equippedPaint } from '../store/locker';
import { onUltra, ultraSnapshot } from './bridge';
import { Rarity } from './Rarity';
import { ITEMS } from './rules';
import { previewsFinish } from './finish';
import { showcaseChannel } from './channel';
import { carFor, shareableCar, cardHost, collection, groups, loadCard, category, publish, revoke, reward, runLabel, styles, wrapLabel, type Card, type StyleEntry } from './showcase';
import './showcase.css';

function Inventory({ card }: { card: Card }) {
  return <div className="sc-collection">
    {groups.map(group => {
      const ids = card[group];
      const title = <><b>{ids.length}</b> {category(group,ids.length)}</>;
      if (!ids.length) return <div className="sc-empty" key={group}>{title}</div>;
      return <details key={group}>
        <summary>{title}</summary>
        <ul>{ids.map(id => {
          const item = group === 'cars' ? carFor(id) : reward(id);
          return <li key={id}>
            <div>{item && 'hex' in item && <i style={{ background: item.hex }} />}{item?.name}</div>
            {group !== 'cars' && <Rarity id={id}/>}
          </li>;
        })}</ul>
      </details>;
    })}
  </div>;
}

// A visitor never sees the signed-in person's local car or inventory, even on an expired link.
function Visitor({ token }: { token: string }) {
  const [card, set] = useState<Card>();
  const [error, fail] = useState(false);
  useEffect(() => {
    let active = true;
    loadCard(token).then(c => { if (active) set(c); }, () => { if (active) fail(true); });
    return () => { active = false; };
  }, [token]);
  return <>
    <div className="sc-cover">
      <small>OC Ultra / Shared collection</small>
      <h2>{card ? carFor(card.cars[0])?.name || 'Showcase' : 'Showcase'}</h2>
      {card && <p>Shared garage snapshot · {card.cars.length} {category('cars',card.cars.length).toLowerCase()}</p>}
    </div>
    {card ? <Inventory card={card}/> : <p role="status">{error ? 'This link is unavailable. It may have been revoked or you may be offline.' : 'Opening the card…'}</p>}
  </>;
}

function Links({ car, wrap, connected }: { car: string; wrap: string; connected: boolean }) {
  const [link, show] = useState('');
  const [busy, wait] = useState(false);
  const [note, say] = useState('');
  const [ask, confirm] = useState(false);
  const [listed, list] = useState(false);
  const featured = shareableCar(car) ? car : 'rossini-gt';
  async function act(remove: boolean) {
    if (busy) return;
    wait(true); say('');
    try {
      if (remove) { await revoke(); show(''); say('Link revoked and any listing removed.'); }
      else {
        const {url,card} = await publish(featured, wrap, listed);
        show(url);
        say((listed ? 'Link and recent listing · ' : 'Link only · ') + groups.map(k => card[k].length + ' ' + category(k,card[k].length).toLowerCase()).join(' · '));
      }
      confirm(false); list(false);
    } catch { say(remove ? 'Could not confirm revocation. Try again.' : 'Could not confirm publication. Check the car and wrap on your account or try the Rossini GT.'); }
    finally { wait(false); }
  }
  if (!connected) return <p className="sc-local">Private preview · Sign in on a connected build to share or revoke a link.</p>;
  return <div className="sc-links">
    {link && <><input aria-label="Public card link" readOnly value={link} onFocus={e=>e.currentTarget.select()} />
      <button onClick={async () => {
        try { await navigator.clipboard.writeText(link); say('Link copied.'); }
        catch { say('Select the link to copy it.'); }
      }}>Copy link</button></>}
    {!cardHost ? <p>Public links need a configured game address.</p> : ask ? <>
      <p>Anyone with the link can see your starter car, verified store cars, wraps, outfits and badges. Your name and balances stay private. A new link replaces the old link and listing.</p>
      <p className="sc-featured">{car !== featured && 'Your selected car stays off this card. '}Featured car · {carFor(featured)?.name} · {wrapLabel(wrap)}</p>
      <label><input type="checkbox" checked={listed} disabled={busy} onChange={e=>list(e.currentTarget.checked)} />
        Also show my featured car and wrap in Recent shares for signed-in players aged 13 and over.</label>
      <button className="oc-primary" disabled={busy} onClick={()=>void act(false)}>Create public link</button>
      <button disabled={busy} onClick={()=>{confirm(false); list(false);}}>Cancel</button>
    </> : <button className="oc-primary" disabled={busy || !car} onClick={()=>confirm(true)}>
      <svg aria-hidden="true" viewBox="0 0 24 24"><path d="m10 13 4-4m-6 1-3 3a4.2 4.2 0 0 0 6 6l3-3m2-2 3-3a4.2 4.2 0 0 0-6-6l-3 3"/></svg>
      {link ? 'Replace link' : 'Share by link'}
    </button>}
    <button className="sc-revoke" disabled={busy} onClick={()=>void act(true)}>Revoke link</button>
    {note && <p role="status">{note}</p>}
  </div>;
}

function Rankings({ connected }: { connected: boolean }) {
  const [rows, set] = useState<StyleEntry[]>();
  const [busy, wait] = useState(false);
  const [error, fail] = useState(false);
  const runs = board('survival');
  return <section className="sc-ranks">
    <h3>Pursuit · This device</h3>
    {runs.length ? <ol>{runs.map((r,i)=><li key={r.when + ':' + i}><span>{runLabel(r)}</span><b>{r.score.toLocaleString()} pts</b></li>)}</ol>
      : <p>Finish a ranked Pursuit run to see the car and wrap you used.</p>}
    {connected && <>
      <h3>Recent shares</h3>
      <p>Players’ featured cars and wraps, newest first. Driving scores stay on this device.</p>
      <button className="sc-refresh" disabled={busy} onClick={async () => {
        wait(true); fail(false);
        try { set(await styles()); } catch { fail(true); } finally { wait(false); }
      }}>{busy ? 'Loading…' : 'Show recent shares'}</button>
      {error && <p role="status">Could not load recent shares.</p>}
      {rows && (rows.length ? <ul>{rows.map((r,i)=><li key={i}>{carFor(r.car)?.name} · {wrapLabel(r.wrap)}</li>)}</ul> : <p>No recent shares yet.</p>)}
    </>}
  </section>;
}

// Use the game's single showroom renderer. Browsing a car never selects it for driving.
function Stage({ game, car, settings, wrap }: { game: Game; car: CarDef; settings: Settings; wrap: string }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const shown = !!wrap && ITEMS.some(i => i.id === wrap && previewsFinish(i));
  useLayoutEffect(() => {
    const cv = canvas.current!;
    cv.width = Math.min(960, Math.round(Math.max(320,cv.clientWidth) * Math.min(2, devicePixelRatio || 1)));
    cv.height = Math.round(cv.width * 9/16);
    const paint = paintForEdition(car, settings.paints, game.hypercarEdition);
    const show = {car:car.id,paint,look:equippedPaint(car.id),...(shown ? {preview:wrap} : {})};
    game.seedStage(cv, show);
    game.openReveal(cv, false, show);
    return () => game.closeReveal();
  }, [game, car, settings.paints, wrap, shown]);
  // The caption names the wrap the card records. The stage wears it when the finish can draw it; Aurora (a pearl
  // shader, not a finish) says so instead of captioning a car that isn't wearing it (review 2026-12-16).
  return <figure>
    <canvas ref={canvas} role="img" aria-label={car.name + ' in the showroom' + (shown ? ' in ' + wrapLabel(wrap) : '')}/>
    <figcaption><strong>{car.name}</strong><span>{wrapLabel(wrap)}{wrap && !shown ? ' (not shown)' : ''}</span></figcaption>
  </figure>;
}

function Private({ game, settings, connected }: { game: Game; settings: Settings; connected: boolean }) {
  const [tab, go] = useState('Card');
  const [pick, select] = useState('');
  const s = ultraSnapshot(), p = game.profile.p;
  const card = collection(p.vehicles,s.owned);
  const car = carFor([pick,p.car,card.cars[0]].find(id=>card.cars.includes(id)) || '');
  const wrap = card.wraps.includes(s.equipped?.paint) ? s.equipped.paint : '';
  return <>
    <header><small>OC Ultra / {connected ? 'My account' : 'This device'}</small><h2>Showcase</h2></header>
    <nav aria-label="Showcase">{['Card','Showroom','Boards'].map(label=>
      <button type="button" key={label} aria-pressed={tab===label} onClick={()=>go(label)}>{label}</button>)}</nav>
    {tab !== 'Boards' && car && <Stage {...{game,car,settings,wrap}} />}
    {tab === 'Showroom' && <>
      <div className="sc-cars">{card.cars.map(id => <button key={id} aria-pressed={car?.id===id} onClick={()=>select(id)}>{carFor(id)?.name}</button>)}</div>
      {car && <button onClick={()=>game.playReveal('reveal')}>Replay reveal</button>}
      <p>Preview any car here. Shared cards can feature the starter or a verified store car. Your driving selection stays the same.</p>
    </>}
    {tab === 'Card' && <section>
      <Inventory card={card}/>
      <Links car={car?.id||''} wrap={wrap} connected={connected}/>
    </section>}
    {tab === 'Boards' && <Rankings connected={connected}/>}
  </>;
}

export function Showcase({ game, settings, token, back }: { game:Game; settings:Settings; token:string; back:()=>void }) {
  const [, update] = useState(0);
  useEffect(() => {
    const sync = () => update(n=>n+1);
    const off = onUltra(sync);
    addEventListener('ocu:cloud',sync);
    return () => { off(); removeEventListener('ocu:cloud',sync); };
  }, []);
  const channel = showcaseChannel(), connected = !!channel?.connected();
  return <section className="oc-showcase" aria-label="Showcase">
    {token ? <Visitor key={token + !!channel} token={token}/> :
      <Private key={(ultraSnapshot().account || '') + connected} game={game} settings={settings} connected={connected}/>}
    <button className="sc-back" onClick={back}>{token ? 'Open game' : 'Back to profile'}</button>
  </section>;
}
