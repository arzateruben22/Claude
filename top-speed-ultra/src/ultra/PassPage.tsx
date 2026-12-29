// Rewards > Pass (owner, 2026-12-23): one card for the season (the level in its emblem, the time left, what Premium gives, one
// buy button), then the track, Free and Premium either side of the level numbers;
// every sixth level is a larger one with its gems under it. Every figure is counted from rules.ts.
import {PASS,PRODUCTS,SEASON_END,seasonActive,type Item,type Ledger,type Product} from './rules';
import {ItemArt,Rw,SeasonEmblem,shortName,slotName} from './RewardArt';
import diamond from './ultra-gem.webp';

const DAY=86_400_000, TOP=PASS.length, WEEKLY=10;
const premium=PASS.map(l=>l.premium);
/** What Premium holds, counted from the track itself. */
export const PASS_COUNTS={wraps:premium.filter(i=>i.slot==='paint').length,badges:premium.filter(i=>i.slot==='award').length,gems:PASS.reduce((n,l)=>n+l.gems,0)};
const daysLeft=(now:number)=>Math.max(0,Math.ceil((SEASON_END-now)/DAY));
type State='earned'|'next'|'locked'|'premium'|'closed';
const STATE:Record<State,string>={earned:'Earned',next:'Next',locked:'Locked',premium:'Needs Premium',closed:'Season closed'};
const Mark=({state}:{state:State})=><span className="up-mark" data-state={state}>{state==='next'?'Next':<Rw name={state==='earned'?'check':'lock'} size={16}/>}</span>;

export function PassPage({s,level,has,now,noShop,through,look,buy,jump}:{s:Ledger;level:number;has:boolean;now:number;noShop:boolean;
  through:string;look:(id:string)=>void;buy:(p:Product)=>void;jump:()=>void}){
  const product=PRODUCTS.find(p=>p.kind==='pass')!,open=seasonActive(now),days=daysLeft(now),price='$'+(product.cents/100).toFixed(2);
  const one=noShop&&!has;               // (Premium isn't sold here: the season is its free track)
  const milestones=PASS.filter(l=>l.gems>0);
  const ahead=(at:number,paid:boolean):State=>!open?'closed':paid&&!has?'premium':at===level+1?'next':'locked';
  const state=(i:Item,at:number,paid:boolean):State=>s.owned.includes(i.id)?'earned':ahead(at,paid);
  const card=(i:Item,at:number,paid:boolean)=>{
    const now=state(i,at,paid);
    return <button className="up-card" data-look={i.id} data-state={now} onClick={()=>look(i.id)}
      aria-label={'Level '+at+(one?'':', '+(paid?'Premium':'Free'))+': '+i.name+'. '+STATE[now]}>
      <ItemArt i={i}/><b>{shortName(i)}</b><small>{slotName(i)}</small><Mark state={now}/></button>;
  };
  return <>
    <section className="up-hero">
      <div className="up-top"><SeasonEmblem level={level}/>
        <div><small>{one?'Season rewards':'Ultra Pass'}</small><h2>California Nights</h2>
          <p className="up-days"><Rw name="calendar" size={18}/>{open?<span><b>{days===1?'Last day':days+' days left'}</b> <span className="up-nb">· {through} PT</span></span>:<span>Season closed</span>}</p></div></div>
      <div className="up-bar">
        <p><b>Level {level}</b> of {TOP}{level>=TOP&&<span>All levels earned</span>}</p>
        <progress value={level} max={TOP} aria-label={'Level '+level+' of '+TOP}/>
        <ol aria-hidden="true">{(one?[]:milestones).map(l=><li key={l.level} className={level>=l.level?'on':undefined} style={{left:l.level/TOP*100+'%'}}>{l.level}</li>)}</ol>
      </div>
      {open?one?<p className="ur-fine">Every level gives a reward, free. You earn levels by driving.</p>:<div className="up-gives">
        <h3><Rw name="crown" size={20}/>{has?'Premium is yours':'Premium adds'}</h3>
        <ul>
          <li data-count="wraps"><Rw name="paint" size={26}/><b>{PASS_COUNTS.wraps}</b><span>wraps</span></li>
          <li data-count="badges"><Rw name="award" size={26}/><b>{PASS_COUNTS.badges}</b><span>badges</span></li>
          <li data-count="gems"><img src={diamond} alt=""/><b>{PASS_COUNTS.gems}</b><span>gems</span></li>
        </ul>
        {has?<p className="up-owned"><Rw name="check" size={18}/>Owned. Premium rewards arrive as you level up.</p>:
<>
          <button data-offer={product.id} className="ur-main up-buy" aria-label={'Get Premium '+price+'. Opens a review first'} onClick={()=>buy(product)}><span>Get Premium</span><span>{price}</span></button>
          <ul className="up-terms"><li><Rw name="check" size={18}/>One payment, no renewal</li><li><Rw name="gift" size={18}/>All premium rewards up to your level now</li></ul></>}
      </div>:<p className="ur-fine">Season closed. Earned items stay in your collection.</p>}
      <details className="ur-how"><summary>How levels work</summary>
        <p>Each distinct weekly goal earns a level: {WEEKLY} per week, {TOP} total. Repeat a goal to catch up one missed week at a time, for pass progress only. {!one&&'Both tracks advance together.'}</p>
      </details>
    </section>
    {open&&level>=3&&level<TOP&&<button className="up-jump" onClick={jump}>Go to level {level+1}<Rw name="down" size={18}/></button>}
    <div className="up-track" data-has={has} data-one={one||undefined}>
      {!one&&<div className="ur-level up-head"><b><Rw name="gift" size={18}/>Free</b><b className="up-lv">Level</b><b><Rw name="crown" size={18}/>Premium</b></div>}
      {PASS.map(l=>{
        const at=open&&l.level===level+1,bonus:State=has&&level>=l.level?'earned':ahead(l.level,true);
        return <div key={l.level} className={'ur-level'+(l.gems&&!one?' up-stone':'')} data-at={level>=l.level?'done':at?'next':'ahead'}>
          {card(l.free,l.level,false)}<b className="up-lv">{l.level}</b>
          {one?null:l.gems>0?<div className="up-pair">{card(l.premium,l.level,true)}
            <p className="up-gems" data-state={bonus}><img src={diamond} alt=""/><b>+{l.gems} gems</b><span><Rw name={bonus==='earned'?'check':'lock'} size={15}/>Level {l.level} bonus</span><span className="ur-sr">. Premium. {STATE[bonus]}</span></p></div>:card(l.premium,l.level,true)}
        </div>;
      })}
    </div>
  </>;
}
