import { useState } from 'react';
import type { CastId } from '../onfoot/cast';
import { ownsUltra } from '../ultra/bridge';
import { Rarity, rankOf } from '../ultra/Rarity';
import { IDS, LOOKS, MUSE, outfitSource, SLOTS, change, defaults, equip, firstFit, fitsOf, resolve, saved, slotsOf, type Fit, type Outfit, type Selection, type Slot } from '../ultra/wardrobe/outfits';
import './wardrobe.css';

export function Wardrobe({ id, locked, initial, selection, show, close }: {
  id:CastId; locked:boolean; initial?:Outfit; selection:Selection; show:(draft:Selection)=>void; close:()=>void;
}) {
  const [active,pick] = useState<Outfit|undefined>(initial ?? selection.slots.top);
  const [scope,filter] = useState<Slot>();
  const [style,setStyle] = useState<Fit>(selection.fits.top ?? firstFit(id));
  const [busy,setBusy] = useState(false);
  const [error,warn] = useState('');
  const choose = (key:Outfit, fit:Fit) => {
    pick(key); setStyle(fit); warn('');
    show(change(scope ? selection : defaults(),key,fit,scope));
  };
  const clear = (all=false) => {
    show(all ? defaults() : change(selection,null,style,scope));
    pick(undefined); warn(''); if (all) filter(undefined);
  };
  const commit = async () => {
    if (busy) return;
    setBusy(true);
    const ok = !locked && await equip(id,selection);
    setBusy(false);
    if (ok) { close(); return; }
    show(saved(id)); pick(undefined); warn('Couldn’t save. Your previous outfit is back.');
  };
  const allowed = !locked && !!resolve(id,selection);
  const missing = IDS.find(key => Object.values(selection.slots).includes(key) && !ownsUltra(key));
  const hint = error || (locked ? 'Preview only · Character locked' : missing
    ? 'Preview only · '+LOOKS[missing].name+' · '+outfitSource(missing)
    : active ? LOOKS[active].name+' · '+slotsOf(active).join(' / ') : 'Choose a set or mix individual pieces');
  return <fieldset className="wr" disabled={busy} aria-label="Wardrobe">
    <div className="wr-tabs" role="group" aria-label="Choose pieces">
      <button aria-pressed={!scope} onClick={()=>{filter(undefined);pick(selection.slots.top);setStyle(selection.fits.top??firstFit(id));}}>Set</button>
      {SLOTS.map(s=><button key={s} aria-pressed={scope===s} onClick={()=>{filter(s);pick(selection.slots[s]);setStyle(selection.fits[s]??firstFit(id));}}>{s}</button>)}
    </div>
    <div className="wr-sets" role="group" aria-label="Outfits">
      {IDS.filter(key=>!scope || slotsOf(key).includes(scope)).map(key=>
        <button key={key} data-look={key} aria-pressed={key===active} onClick={()=>choose(key,style)}>
          {rankOf(key) ? <Rarity id={key}/> : <i aria-hidden="true" style={{backgroundColor:LOOKS[key].color}}/>}
          <span>{LOOKS[key].name}</span>
        </button>)}
      {scope && <button onClick={()=>clear()}>Remove</button>}
    </div>
    {active && MUSE[active] && (!scope || MUSE[active]![scope]) && fitsOf(id).length>1 && <div className="wr-fit" role="group" aria-label={LOOKS[active].name+' fit'}>
      <span>One unlock</span>
      {fitsOf(id).map(fit=><button key={fit} aria-pressed={fit===style} onClick={()=>choose(active,fit)}>{fit}</button>)}
    </div>}
    <div className="wr-note" role="status">
      {active && !error && !busy && <Rarity id={active}/>}
      <span>{busy ? 'Saving…' : hint}</span>
    </div>
    <div className="wr-actions">
      <button id="wardrobe-equip" className="btn primary" disabled={!allowed} onClick={commit}>Equip</button>
      <button id="wardrobe-default" className="btn" onClick={()=>clear(true)}>Default</button>
      <button id="wardrobe-cancel" className="btn" onClick={close}>Cancel</button>
    </div>
  </fieldset>;
}
