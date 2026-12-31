// The character picker (owner, 2026-11-11): six cards (three men, three women) with each character's portrait (since
// 2026-12-07 the blocky figure's head and shoulders, three-quarter on, rendered from src/onfoot/blocky by the cast test
// page; until then cropped from the owner's face sheets), and a live 3D turntable of the one selected (castStage.ts,
// the in-game build of that character). Choosing saves Settings.character; from then on the character is the driver
// everywhere: the cockpit's arms and the on-foot avatar in both venues. The six are cosmetic: no gameplay difference.
// Until the player chooses, the game keeps the old look (a saved presentation and skin tone); the picker opens on the
// character closest to it (cast.ts closestCharacter).
// (2026-11-12) The pack's two characters (cast.ts CAST_PACK: "Chad" and "Chadaline", working names) are shown under the
// six as a locked pack: their cards, preview and turntable work, but they can be chosen only while the pack is unlocked
// (src/game/castPack.ts): the store's entitlement, which nothing sells today, or in a test-mode build the switch
// labelled TEST below, which is not a purchase and grants nothing in the store.
import { feetInches } from './units';
import { STREETS_CLOSED } from '../game/streets-open';
import { useEffect, useRef, useState } from 'react';
import { CAST, castById, closestCharacter, CastId, CAST_PACK, CASE_CAST, isPackId } from '../onfoot/cast';
import { iapPrice } from '../store/iap';
import { CHAD_SKU } from '../store/catalog';
import { packSwitch, packUnlocked, packOwned, packTestOffered, packOffer, playableCharacter, caseUnlocked } from '../game/castPack';
import { SKINS } from '../game/drivers';
import type { Settings } from '../game/settings';
import { DEFAULT_CHARACTER } from '../game/settings';
import { onUltra } from '../ultra/bridge';
import { change, defaults, firstFit, saved, tierOf, wardrobeKey, SLOTS, LOOKS, type Outfit, type Selection } from '../ultra/wardrobe/outfits';
import { Wardrobe } from './Wardrobe';
import { LUNA } from '../ultra/rules';
import { LunaGate } from '../ultra/LunaGate';
import { Rarity } from '../ultra/Rarity';
import type { Stage } from './castStage';
// (the app build hides the pack while it is coming soon: src/platform.ts SHOW_COMING_SOON)
import { GEMS_ON, SAYS_TEST, SHOW_COMING_SOON } from '../platform';
import mateo from './assets/cast/mateo-reyes.webp';
import danny from './assets/cast/danny-tran.webp';
import marcus from './assets/cast/marcus-bell.webp';
import leila from './assets/cast/leila-farahani.webp';
import jas from './assets/cast/jas-cruz.webp';
import kate from './assets/cast/kate-morgan.webp';
import chad from './assets/cast/chad.webp';
import {chadPreviewReady} from '../onfoot/chad/palette';
import chadaline from './assets/cast/chadaline.webp';
import luna from './assets/cast/luna.webp';
import shadow from './assets/cast/mystery-luna.webp';

export const PORTRAITS: Record<CastId, string> = { 'mateo-reyes': mateo, 'danny-tran': danny, 'marcus-bell': marcus, 'leila-farahani': leila, 'jas-cruz': jas, 'kate-morgan': kate,
  get chad() {
    return chadPreviewReady() ? (globalThis as typeof globalThis & {__chadCard?: string}).__chadCard || chad : chad;
  },
  chadaline, luna };

declare global { interface Window { __castStage?: Stage['state'] } }

export function CastPicker({ onStore, settings, update, onClose, preview, who, onRewards }: { onStore?: () => void; preview?:Outfit; who?:CastId; onRewards?:(item:string)=>void; settings: Settings; update: (p: Partial<Settings>) => void; onClose: () => void }) {
  const unlocked = packUnlocked(settings), owned = packOwned(), testOffered = packTestOffered(), offer = packOffer();
  const chosen = playableCharacter(settings);
  const closest = closestCharacter(settings.presentation, SKINS[Math.max(0, Math.min(SKINS.length - 1, settings.skin))]);
  const [sel, setSel] = useState<CastId>(who ?? chosen?.id ?? closest);
  const [draft,show] = useState<Selection | undefined>(() => preview ? change(defaults(),preview,firstFit(sel)) : undefined);
  const [revision,bump] = useState(0);
  const [showSkip,setShowSkip] = useState(false);
  const [closeUp,setCloseUp] = useState(false);
  useEffect(()=>{ if (!draft) setCloseUp(false); },[!!draft]);
  useEffect(()=>{ stage.current?.closer(closeUp); },[closeUp]);
  useEffect(()=>{
    if (!draft?.fits.top || matchMedia('(prefers-reduced-motion: reduce)').matches) { setShowSkip(false); return; }
    setShowSkip(true);
    const timer = window.setTimeout(()=>setShowSkip(false),1200);
    return ()=>clearTimeout(timer);
  },[draft?.fits.top]);
  const live = useRef({sel,draft});
  live.current = {sel,draft};
  useEffect(()=>{
    let account = wardrobeKey();
    return onUltra(()=>{
      if (account !== wardrobeKey()) { account = wardrobeKey(); show(undefined); }
      bump(n=>n+1);
    });
  },[]);
  const canvas = useRef<HTMLCanvasElement>(null);
  const stage = useRef<Stage | null>(null);
  const [err, setErr] = useState('');
  useEffect(() => {
    let dead = false;
    const quality = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches ? 'phone' : 'high';
    import('./castStage').then(({ castStage }) => {
      if (dead || !canvas.current) return;
      try { stage.current = castStage(canvas.current, quality); stage.current.show(live.current.sel,live.current.draft); window.__castStage = stage.current.state; } catch (e) { setErr(String((e as Error)?.message ?? e)); }
    }, (e) => setErr(String(e)));
    return () => { dead = true; stage.current?.dispose(); stage.current = null; delete window.__castStage; };
    // (the stage is made once; show() follows the selection below)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => { stage.current?.show(sel,draft); }, [sel,draft,revision]);
  useEffect(() => {
    // (in the menu the sheet scrolls, on a card over the pause screen the card itself)
    for (const q of ['.panel', '.sheet-scroll']) { const el = canvas.current?.closest(q); if (el) el.scrollTop = 0; }
  },[!!draft]);
  const c = castById(sel)!;
  const caseLocked = c.unlock === 'case' && !caseUnlocked(c.id);
  const locked = c.unlock === 'pack' ? !unlocked : caseLocked;
  const lunaLine = GEMS_ON && LUNA.on ? ' Luna, Epic, comes from After Hours Cases or directly.' : '';
  const packLine = offer.onSale ? 'Get the Chad Pack' : `Chad pack: coming soon, ${offer.price}, ${offer.age}+`, sells = c.unlock === 'pack' && locked && offer.onSale && !!onStore;
  return <>
    {/* where am I, and one way back (menus pass, owner 2026-12-21): the Wardrobe names its way back to the character */}
    {draft && <div className="crumb-bar"><button type="button" className="crumb-back" onClick={()=>preview?onClose():show(undefined)}><i aria-hidden="true">‹</i>{preview ? 'Back' : 'Character'}</button><span className="crumb-here">Wardrobe</span></div>}
    <h2 className={draft?'wr-title':undefined}>{draft ? 'Wardrobe' : 'Character'}</h2>
    {!draft && (SHOW_COMING_SOON || unlocked || offer.onSale ? <p className="fine">Six drivers to choose from, plus Chad{offer.onSale ? ', from the Chad Pack' : ', in a pack coming soon'}.{lunaLine} Who you pick is who you see on the wheel, in the seat and on foot at {STREETS_CLOSED ? '' : 'Diamond Boulevard and '}Vega &amp; Vinnie's. Looks only: every character drives the same.</p> : <p className="fine">Six drivers to choose from.{lunaLine} Who you pick is who you see on the wheel, in the seat and on foot at {STREETS_CLOSED ? '' : 'Diamond Boulevard and '}Vega &amp; Vinnie's. Looks only: every character drives the same.</p>)}
    <div className={draft?'cast-pick fitting':'cast-pick'}>
      <figure className="cast-stage" data-tier={draft && tierOf(draft)}>
        <div className="stage-box"><i aria-hidden="true"/><canvas ref={canvas} aria-label={`${c.name}, turning`} /></div>
        <figcaption><b>{c.name}</b>{draft ? <>
          {SLOTS.map(s=>{ const key=draft.slots[s]; return key && <span className="wr-worn" key={s}>{s.charAt(0).toUpperCase()+s.slice(1)} <em>{LOOKS[key].name}</em></span>; })}
          <button className="btn" onClick={()=>stage.current?.rotate()}>Rotate</button>
          <button className="btn" aria-pressed={closeUp} onClick={()=>setCloseUp(v=>!v)}>{closeUp?'Full look':'Closer'}</button>
          {showSkip && <button className="btn" onClick={()=>{ stage.current?.skip(); setShowSkip(false); }}>Skip reveal</button>}
        </> : <><span>{c.age} · {feetInches(c.heightCm)} · {c.build}</span><span>{c.from}</span>
          {GEMS_ON && <button id="wardrobe-open" type="button" className="btn go-card" aria-label="Wardrobe" onClick={()=>show(saved(sel))}><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 7a2 2 0 1 1 2-2M12 7v2l9 6.5a1 1 0 0 1-.6 1.8H3.6a1 1 0 0 1-.6-1.8L12 9"/></svg><span>Wardrobe<small>Outfits and sets</small></span><i aria-hidden="true">›</i></button>}</>}{err && <span className="fine">The 3D view couldn't start on this device.</span>}</figcaption>
      </figure>
      {draft ? <Wardrobe id={sel} initial={preview} locked={locked} selection={draft} show={show} close={()=>preview?onClose():show(undefined)} /> : <>
      <div className="cast-grid" role="radiogroup" aria-label="Character">
        {CAST.map((x) => (
          <button key={x.id} type="button" role="radio" aria-checked={sel === x.id} className={'cast-card' + (sel === x.id ? ' on' : '') + (chosen?.id === x.id ? ' mine' : '')} onClick={() => setSel(x.id)}>
            <img src={PORTRAITS[x.id]} alt="" width={160} height={200} />
            <b>{x.name}</b>
            <small>{x.age} · {feetInches(x.heightCm)}</small>
            {chosen?.id === x.id && <em>Driving now</em>}
            {!chosen && closest === x.id && <em>Closest to your look</em>}
          </button>
        ))}
      </div>
{/* (owner, 2026-12-29) Luna until she can be had: her hair and its flowers in the dark, "???" and Locked. A picture, not a choice */}
      {!GEMS_ON && LUNA.on && !caseUnlocked(LUNA.character) && <div className="cast-grid cast-myst"><div className="cast-card locked" role="img" aria-label="Mystery driver: locked"><img src={shadow} alt="" width={160} height={200} /><b aria-hidden="true">???</b><small aria-hidden="true">Locked</small></div></div>}
{GEMS_ON && LUNA.on && <section className={'cast-case' + (caseUnlocked(LUNA.character) ? ' open' : '')} aria-label="After Hours character">
        <header><b>After Hours</b><Rarity id={LUNA.item} /></header>
        <div className="cast-grid" role="radiogroup" aria-label="After Hours character">
          {CASE_CAST.map((x) => { const mine = caseUnlocked(x.id); return (
            <button key={x.id} type="button" role="radio" aria-checked={sel === x.id} data-cast={x.id} className={'cast-card case' + (mine ? '' : ' locked') + (sel === x.id ? ' on' : '') + (chosen?.id === x.id ? ' mine' : '')} onClick={() => setSel(x.id)}>
              <img src={PORTRAITS[x.id]} alt="" width={160} height={200} />
              <b>{x.name}</b>
              <small>{x.age} · {feetInches(x.heightCm)}</small>
              {!mine && <em className="lock">Locked</em>}
              {chosen?.id === x.id && <em>Driving now</em>}
            </button>
          ); })}
          <LunaGate onRewards={onRewards} />
        </div>
      </section>}
{SHOW_COMING_SOON || owned || offer.onSale || testOffered ?       <section className={'cast-pack' + (unlocked ? ' open' : '')} aria-label="Chad pack">
        <header><b>Chad pack</b><span id="cast-pack-state">{owned ? 'Unlocked' : unlocked ? SAYS_TEST ? 'TEST unlock on · not a purchase' : 'On loan · not a purchase' : `${offer.onSale ? 'With the Rovente' : 'Coming soon'} · ${iapPrice(CHAD_SKU) ?? offer.price} · ${offer.age}+`}</span></header>
        <div className="cast-grid" role="radiogroup" aria-label="Pack characters">
          {CAST_PACK.identities.map((x) => (
            <button key={x.id} type="button" role="radio" aria-checked={sel === x.id} className={'cast-card pack' + (unlocked ? '' : ' locked') + (sel === x.id ? ' on' : '') + (chosen?.id === x.id ? ' mine' : '')} onClick={() => setSel(x.id)}>
              <img src={PORTRAITS[x.id]} alt="" width={160} height={200} />
              <b>{x.name}</b>
              <small>{x.age} · {feetInches(x.heightCm)}</small>
              {!unlocked && <em className="lock">Locked</em>}
              {unlocked && !owned && <em className="test">{SAYS_TEST ? 'TEST' : 'On loan'}</em>}
              {chosen?.id === x.id && <em>Driving now</em>}
            </button>
          ))}
        </div>
        <p className="fine">{owned ? 'Chad and the Rovente are yours. The car is in your Garage.' : offer.onSale ? `One more driver, sold together with the Rovente in the Store (${offer.age}+ to buy). You can look at him here.` : `One more driver, coming together with the Rovente for ${offer.price} (${offer.age}+ to buy). Not on sale: nothing can be bought yet. The car is in the Garage, locked too. You can look at him here.`} Looks only: he drives the same as everyone else.</p>
        {testOffered && !owned && <>
          {unlocked
            ? <button type="button" className="btn" id="cast-pack-test" onClick={() => update({ packTest: false, ...(isPackId(settings.character) ? { character: DEFAULT_CHARACTER } : {}) })}>{packSwitch(true)}</button>
            : <button type="button" className="btn" id="cast-pack-test" onClick={() => update({ packTest: true })}>{packSwitch(false)}</button>}
          <p className="fine">Your own copy only. This switch lets you play the two and drive the pack's car now; it is not a purchase, nothing is charged, and it adds nothing to your store items.</p>
        </>}
      </section> : null}
      </>}
    </div>
    {!draft && <>
    
    <div className="row">
      <button className="btn primary" disabled={(locked && !sells) || chosen?.id === sel} onClick={() => { if (sells) { onStore!(); return; } if (locked) return; update({ character: sel, presentation: c.presentation }); onClose(); }}>{caseLocked ? `${c.first} is locked` : locked ? packLine : chosen?.id === sel ? `${c.first} is driving` : `Drive as ${c.first}`}</button>
    </div>
    </>}
  </>;
}
