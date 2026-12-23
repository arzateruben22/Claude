// Rewards > Wallet's shop (owner, 2026-12-23): gem packs with a heap that grows, small top-ups apart, the first-pack extra said
// once, and the two offers with what is in them as a list. Prices, bonuses and "most gems per dollar" are worked out from rules.ts.
import type {ReactNode} from 'react';
import {clubWrap,FIRST_PACK_PERCENT,item,PRODUCTS,type Ledger,type Product} from './rules';
import {CaseArt,GemPile,ItemArt,Rw} from './RewardArt';
import {ClubCrest} from './WalletArt';
import diamond from './ultra-gem.webp';

const dollars=(c:number)=>'$'+(c/100).toFixed(2), n=(v:number)=>v.toLocaleString('en-US');
const packs=PRODUCTS.filter(p=>p.kind==='pack');
/** Under 500 gems: a small top-up. */
export const TOP_UPS=packs.filter(p=>p.gems<500), PACKS=packs.filter(p=>p.gems>=500);
const rate=(p:Product)=>p.gems/p.cents;
/** The one pack with more gems per dollar than every other (none on a tie). */
export const BEST=(()=>{const [a,b]=[...packs].sort((x,y)=>rate(y)-rate(x));return rate(a)>rate(b)?a.id:'';})();
const reviewLabel=(p:Product,extra:string)=>dollars(p.cents)+(p.kind==='club'?'/month':'')+', '+p.name+extra+'. Opens a review first';

export function GemPacks({s,buy}:{s:Ledger;buy:(p:Product)=>void}){
  const first=!s.firstPack,bonus=(p:Product)=>first?p.gems*FIRST_PACK_PERCENT/100:0;
  const pack=(p:Product,k:number,small=false)=>{
    const more=bonus(p);
    return <section key={p.id} className={small?'uw-top':'uw-pack'} data-pack={p.id}>
      {!small&&p.id===BEST&&<span className="uw-flag" data-best>Most gems per dollar</span>}
      {small?<img src={diamond} alt=""/>:<GemPile size={k+1}/>}
      <h4>{n(p.gems)}<span className="ur-sr"> Ultra Gems</span>{more>0&&<em>+{n(more)}<span className="ur-sr"> bonus gems</span></em>}</h4>
      <button data-offer={p.id} className={small?undefined:'ur-main'} aria-label={reviewLabel(p,more?' plus '+n(more)+' bonus gems':'')} onClick={()=>buy(p)}>{dollars(p.cents)}</button>
    </section>;
  };
  return <>
    <div className="ur-shop-title"><h3>Gem packs</h3><span>US test prices</span></div>
    {first&&<p className="uw-first" data-first-pack><Rw name="gift" size={24}/><span><b>{FIRST_PACK_PERCENT}% extra on your first gem pack</b> Any size, one time. The + on each pack is what it adds.</span></p>}
    <div className="uw-packs">{PACKS.map((p,k)=>pack(p,k))}</div>
    <h3 className="ur-head">Small top-ups</h3>
    <div className="uw-tops">{TOP_UPS.map((p,k)=>pack(p,k,true))}</div>
  </>;
}
const Tick=({children}:{children:ReactNode})=><li><Rw name="check" size={18}/><span>{children}</span></li>;
/** The starter pack and the Club. `state`: what stands where the button would be once it is owned. */
export function OfferCard({p,now,state,disabled,look,buy}:{p:Product;now:number;state:string;disabled:boolean;look:(id:string)=>void;buy:(p:Product)=>void}){
  const club=p.kind==='club',wrap=item(club?clubWrap(now):'starter_wrap');
  return <section className="ur-deal uw-offer" data-kind={p.kind}>
    <div className="uw-art">{club?<ClubCrest/>:<><CaseArt/><GemPile size={2}/></>}</div>
    <div className="uw-name"><small>{club?'Monthly membership':'Once per account'}</small><h3>{p.name}</h3></div>
    <ul>{club?<>
      <Tick>40 gems each day you sign in</Tick><Tick>No ads during membership</Tick><Tick>A new wrap each month, yours to keep after cancellation</Tick>
    </>:<>
      <Tick>{n(p.gems)} gems</Tick><Tick>The exclusive First Light wrap</Tick><Tick>One After Hours Case</Tick>
    </>}</ul>
    <button className="uw-wrap" onClick={()=>look(wrap.id)}><ItemArt i={wrap}/><span>{club?'This month: '+wrap.name:wrap.name}</span><i aria-hidden="true">›</i></button>
    {state?<p className="up-owned"><Rw name="check" size={18}/>{state}</p>:
      <button data-offer={p.id} className="ur-main" disabled={disabled} aria-label={reviewLabel(p,'')} onClick={()=>buy(p)}>{dollars(p.cents)}{club?'/month':''}</button>}
    {(club||!state)&&<p className="ur-fine">{club?'Renews monthly until you cancel. ':''}US only, ages 13+; under 18 a parent or guardian must agree.{club?'':' You see the case’s exact odds before you buy.'}</p>}
  </section>;
}
