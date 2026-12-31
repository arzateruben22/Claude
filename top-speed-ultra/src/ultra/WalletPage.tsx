// Rewards > Wallet's shop (owner, 2026-12-23): gem packs with a heap that grows, small top-ups apart, the first-pack extra said
// once, and the two offers with what is in them as a list. Prices, bonuses and "most gems per dollar" are worked out from rules.ts.
import {clubWrap,FIRST_PACK_PERCENT,item,PRODUCTS,type Ledger,type Product} from './rules';
import {DEMO_STORE} from '../store/config';
import {CaseArt,GemPile,ItemArt,Rw} from './RewardArt';
import {ClubCrest} from './WalletArt';
import diamond from './ultra-gem.webp';

const dollars=(c:number)=>'$'+(c/100).toFixed(2), n=(v:number)=>v.toLocaleString('en-US');
const packs=PRODUCTS.filter(p=>p.kind==='pack');
/** Under 500 gems: a small top-up. */
export const TOP_UPS=packs.filter(p=>p.gems<500), PACKS=packs.filter(p=>p.gems>=500);
const rate=(p:Product)=>p.gems/p.cents;
/** The one gem pack with more gems per dollar than every other pack (none on a tie). Of the packs only: the starter pack, once per
 *  account, gives more for its price, and so may the Club to somebody who signs in every day. The badge says so. */
export const BEST=(()=>{const [a,b]=[...packs].sort((x,y)=>rate(y)-rate(x));return rate(a)>rate(b)?a.id:'';})();
const reviewLabel=(p:Product,extra:string)=>dollars(p.cents)+', '+p.name+extra+'. Opens a review first';

export function GemPacks({s,buy}:{s:Ledger;buy:(p:Product)=>void}){
  const first=!s.firstPack,bonus=(p:Product)=>first?p.gems*FIRST_PACK_PERCENT/100:0;
  const pack=(p:Product,k:number,small=false)=>{
    const more=bonus(p);
    return <section key={p.id} className={small?'uw-top':'uw-pack'} data-pack={p.id}>
      {!small&&p.id===BEST&&<span className="uw-flag" data-best>Most gems per dollar of the gem packs</span>}
      {small?<img src={diamond} alt=""/>:<GemPile size={k}/>}
      <h4>{n(p.gems)}<span className="ur-sr"> Ultra Gems</span>{more>0&&<em>{!small&&<Rw name="gift" size={15}/>}+{n(more)}{small?' extra':' first pack'}<span className="ur-sr"> bonus gems</span></em>}</h4>
      <button data-offer={p.id} className={small?undefined:'ur-main'} aria-label={reviewLabel(p,more?' plus '+n(more)+' bonus gems':'')} onClick={()=>buy(p)}>{dollars(p.cents)}</button>
    </section>;
  };
  return <>
    <div className="ur-shop-title"><h3>Gem packs</h3><span>{DEMO_STORE?'US test prices':'US prices'}</span></div>
    {first&&<p className="uw-first" data-first-pack><Rw name="gift" size={24}/><span><b>{FIRST_PACK_PERCENT}% extra on your first gem pack</b> Any size, one time</span></p>}
    <div className="uw-packs">{PACKS.map((p,k)=>pack(p,k))}</div>
    <h3 className="ur-head">Small top-ups</h3>
    <div className="uw-tops">{TOP_UPS.map((p,k)=>pack(p,k,true))}</div>
  </>;
}
/** The starter pack and the Club. `state`: what stands where the button would be once it is owned; `renews`: false once a
 *  running Club has been cancelled. */
export function OfferCard({p,now,state,renews,disabled,look,buy}:{p:Product;now:number;state:string;renews:boolean;disabled:boolean;look:(id:string)=>void;buy:(p:Product)=>void}){
  const club=p.kind==='club',wrap=item(club?clubWrap(now):'starter_wrap');
  return <section className="ur-deal uw-offer" data-kind={p.kind}>
    <div className="uw-art">{club?<ClubCrest/>:<GemPile size={0}/>}</div>
    <div className="uw-name"><small>{club?'Monthly membership':'Once per account'}</small><h3>{p.name}</h3></div>
    {club?<><ul>
      {['40 gems each day you sign in','No ads during membership','A new wrap each month, yours to keep after cancellation'].map(t=><li key={t}><Rw name="check" size={18}/><span>{t}</span></li>)}
    </ul>
    <button className="uw-wrap" data-look={wrap.id} onClick={()=>look(wrap.id)}><ItemArt i={wrap}/><span>This month: {wrap.name}</span><Rw name="chev" size={18}/></button></>:
    <div className="uw-in">
      <p><img src={diamond} alt=""/><b>{n(p.gems)}</b><span>gems</span></p>
      <button data-look={wrap.id} aria-label={'See the exclusive '+wrap.name} onClick={()=>look(wrap.id)}><ItemArt i={wrap}/><b>{wrap.name.replace(/ wrap$/,'')}</b><span>exclusive wrap<Rw name="chev" size={14}/></span></button>
      <p><CaseArt/><b>1</b><span>After Hours Case</span></p>
    </div>}
    {state?<p className="up-owned"><Rw name="check" size={18}/>{state}</p>:
      <button data-offer={p.id} className="ur-main up-buy" disabled={disabled} aria-label={(club?'Join the Club':'Get '+p.name)+', '+dollars(p.cents)+(club?'/month':'')+'. Opens a review first'} onClick={()=>buy(p)}><span>{club?'Join the Club':'Get '+p.name}</span><span>{dollars(p.cents)}{club?'/month':''}</span></button>}
    {(club||!state)&&<p className="ur-fine">{club?state&&!renews?'It ends then and will not renew. ':'Renews monthly until you cancel. ':''}US only, ages 13+; under 18 a parent or guardian must agree.{club?'':' You see the case’s exact odds before you buy.'}</p>}
  </section>;
}
