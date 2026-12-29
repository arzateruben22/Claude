// The Rooftop Key's own disclosure and its fixed prices (owner, 2026-12-21, "Yes to all"; CLAUDE.md "Gems and cases"): shown
// with the odds before every case purchase and open, and on the key's page. Every number comes from rules.ts. Nothing here
// renders while ROOFTOP_KEY.on is false.
import {IOS_APP} from '../platform';
import {CONFIG} from '../store/config';
import {ItemArt} from './RewardArt';
import {item,keyQuote,ROOFTOP_KEY,type Ledger} from './rules';
const KEY=ROOFTOP_KEY.item;
const n=(v:number)=>v.toLocaleString('en-US');
const gems=(v:number)=>n(v)+' gems'+(IOS_APP||CONFIG.closed?'':' · ≈$'+(v/100).toFixed(2));
const pct=(bp:number)=>(Math.round(bp)/100).toLocaleString('en-US',{maximumFractionDigits:2})+'%';

export function KeyOdds({s}:{s:Ledger}){
  if(!ROOFTOP_KEY.on)return null;
  const q=keyQuote(s),def=item(KEY);
  if(q.owned)return <section className="ur-tempesta" data-rooftop-key="owned" role="group" aria-label="Rooftop Key">
    <ItemArt i={def}/><b>Rooftop Key · Rare · yours</b><p>It opens the roof deck at The Schefller. A case can’t bring it again.</p></section>;
  return <section className="ur-tempesta" data-rooftop-key="open" role="group" aria-label="Rooftop Key odds"><div className="ur-t">
    <div className="ur-t-head"><ItemArt i={def}/><b>Rooftop Key</b><span className="ur-chip" data-rank="rare">Rare · tier 2 of 4</span></div>
    <p className="ur-t-chance"><span data-key-chance><em>{pct(q.bp)}</em> on the next case</span></p>
    <div className="ur-t-tiles">
      <div className="ur-stat ur-stat-wide" data-key-direct><small>Get it directly</small><b>{n(def.gems)} gems</b><span>or {def.credits} Style Credits, or {n(ROOFTOP_KEY.cash)} cash</span></div>
    </div>
    <p className="ur-t-foot">No number of cases is sure to bring it; its direct price is. It comes once and is never sold back, traded or gifted.</p>
  </div></section>;
}

/** the key's page: what it opens and its three fixed prices */
export function KeyDetail({s,cash,age,busy,onGems,onCredits,onCash}:{s:Ledger;cash:number;age:number;busy:boolean;
  onGems:()=>void;onCredits:()=>void;onCash:()=>void}){
  const def=item(KEY);
  if(s.owned.includes(KEY))return <KeyOdds s={s}/>;
  return <>
    <p>Opens the roof deck at The Schefller: the lap pool, the jacuzzi, the big screen and the Overlook. A place to go, never an advantage in a drive. The lobby and every floor below stay free.</p>
    {(!age||age>=13)&&<button className="ur-main" data-key-buy="gems" onClick={onGems}>Get directly · {gems(def.gems)}</button>}
    <button data-key-buy="credits" disabled={busy||s.styleCredits<def.credits} onClick={onCredits}>Redeem · {def.credits} Style Credits</button>
    <button data-key-buy="cash" disabled={busy||cash<ROOFTOP_KEY.cash} onClick={onCash}>Pay {n(ROOFTOP_KEY.cash)} cash · you have {n(Math.floor(cash))}</button>
    <p className="ur-fine">Cash is earned by driving only.</p>
    <KeyOdds s={s}/>
  </>;
}
