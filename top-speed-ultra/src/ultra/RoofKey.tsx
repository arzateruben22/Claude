// The Rooftop Key's own disclosure and its fixed prices (owner, 2026-12-21, "Yes to all"; CLAUDE.md "Gems and cases"): shown
// with the odds before every case purchase and open, and on the key's page. Every number comes from rules.ts. Nothing here
// renders while ROOFTOP_KEY.on is false.
import {BONUSES,CASE_PRICES,item,keyQuote,ROOFTOP_KEY,topUp,type Ledger} from './rules';
const KEY=ROOFTOP_KEY.item;
const n=(v:number)=>v.toLocaleString('en-US');
const gems=(v:number)=>n(v)+' gems · ≈$'+(v/100).toFixed(2);
const pct=(bp:number)=>(Math.round(bp)/100).toLocaleString('en-US',{maximumFractionDigits:2})+'%';
const cases=(v:number)=>v+' more '+(v===1?'case':'cases');

export function KeyOdds({s,buy}:{s:Ledger;buy:boolean}){
  if(!ROOFTOP_KEY.on)return null;
  const q=keyQuote(s),def=item(KEY);
  if(q.owned)return <section className="ur-tempesta" data-rooftop-key="owned" role="group" aria-label="Rooftop Key">
    <b>Rooftop Key · Rare · yours</b><p>It opens the roof deck at The Schefller. A case can’t bring it again.</p></section>;
  const more=Math.max(0,q.in-s.cases.length),cost=more*CASE_PRICES[1],pack=topUp(s,cost);
  const tens=Math.floor(more/10)*CASE_PRICES[10]+Math.min(more%10*CASE_PRICES[1],CASE_PRICES[10]);
  return <section className="ur-tempesta" data-rooftop-key="open" role="group" aria-label="Rooftop Key odds and most it can take"><div className="ur-t">
    <div className="ur-t-head"><b>Rooftop Key</b><span className="ur-chip" data-rank="rare">Rare · tier 2 of 4</span></div>
    <p className="ur-t-chance"><span data-key-chance><em>{pct(q.bp)}</em> on the next case</span></p>
    <div className="ur-t-tiles">
      <div className="ur-stat ur-stat-wide" data-key-most><small>Most it can take</small>
        <b>{q.in?cases(q.in):'No more cases'}</b>
        {!q.in?<span>Your Style Credits already cover it</span>:buy?<>
          <span className="ur-fig">{more?gems(cost):'$0.00'}</span>
          <span>{[s.cases.length?Math.min(q.in,s.cases.length)+' already in your stock':'',tens<cost?n(tens)+' gems with ten-case buys':'',
            more?pack?'or one $'+(pack.product.cents/100).toFixed(2)+' gem pack with your balance':'covered by your balance':'your unopened cases reach it'].filter(Boolean).join(' · ')}</span>
        </>:<span>Earned cases only for you · paid cases are US only, ages 13+</span>}
      </div>
      <div className="ur-stat"><small>Get it directly</small><b>{n(def.gems)} gems</b><span>or {def.credits} Style Credits, or {n(ROOFTOP_KEY.cash)} cash</span></div>
    </div>
    <p className="ur-t-foot">No counter of its own. The most it can take counts saving every Style Credit: each case brings an item you don’t own or at least {Math.min(...Object.values(BONUSES))} Style Credits, and {def.credits} redeem the key. It comes once and is never sold back, traded or gifted.</p>
  </div></section>;
}

/** the key's page: what it opens and its three fixed prices */
export function KeyDetail({s,cash,buy,age,busy,onGems,onCredits,onCash}:{s:Ledger;cash:number;buy:boolean;age:number;busy:boolean;
  onGems:()=>void;onCredits:()=>void;onCash:()=>void}){
  const def=item(KEY);
  if(s.owned.includes(KEY))return <KeyOdds s={s} buy={buy}/>;
  return <>
    <p>Opens the roof deck at The Schefller: the lap pool, the jacuzzi, the big screen and the Overlook. A place to go, never an advantage in a drive. The lobby and every floor below stay free.</p>
    {(!age||age>=13)&&<button className="ur-main" data-key-buy="gems" onClick={onGems}>Get directly · {gems(def.gems)}</button>}
    <button data-key-buy="credits" disabled={busy||s.styleCredits<def.credits} onClick={onCredits}>Redeem · {def.credits} Style Credits</button>
    <button data-key-buy="cash" disabled={busy||cash<ROOFTOP_KEY.cash} onClick={onCash}>Pay {n(ROOFTOP_KEY.cash)} cash · you have {n(Math.floor(cash))}</button>
    <p className="ur-fine">Cash is earned by driving only.</p>
    <KeyOdds s={s} buy={buy}/>
  </>;
}
