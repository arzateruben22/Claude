import { STREETS_CLOSED } from '../game/streets-open';
import {useEffect,useLayoutEffect,useRef,useState,type CSSProperties} from 'react';
import type {Game} from '../game/Game';
import {IOS_APP} from '../platform';
import {CASE_WAYS,CONFIG,DEMO_STORE} from '../store/config';
import {onUltra,previewUltra} from './bridge';
import {authority,funnel} from './authority';
import {casesNeedAccount,checkClub,context,recordAge,reloadWallet,submit,wallet,walletStatus} from './wallet';
import {allowedCases,available,BONUSES,BUNDLES,CASE_PRICES,bundlePrice,calendar,clubActive,clubWrap,featured,FIRST_PACK_PERCENT,
  GOALS,HALO,item,ITEMS,LUNA,newerItems,ODDS,oldSure,price,PRODUCTS,quote,ROOFTOP_KEY,SEASON,SEASON_END,TEMPESTA,topUp,
  type Goal,type Intent,type Item,type Ledger,type Product,TIERS} from './rules';
import {FinishPreview} from './FinishPreview';
import tempestaPic from '../ui/assets/cars/rossini-corsa.webp';
import closed from './after-hours-closed.webp';
import opened from './after-hours-open.webp';
import coin from './style-credit.webp';
import diamond from './ultra-gem.webp';
import './rewards.css';

import {NightDrive,WalletGem} from './WalletArt';
import {CaseStack,GOAL_ICON,ItemArt,RewardDefs,rideMasks,Rw,slotName,type RwIcon} from './RewardArt';
import {PassPage} from './PassPage';
import {GemPacks,OfferCard} from './WalletPage';
import './rewardsLook.css';
import {Rarity} from './Rarity';
import lunaFace from '../ui/assets/cast/luna.webp';
import {epicChance,lunaChance,pct} from './LunaGate';
import {haloSpeed} from './haloDrive';
import {CAR_MILES} from '../game/progress';
import {carById} from '../game/cars';
import {SHIPPED} from '../game/carPictures';
import {KeyDetail,KeyOdds} from './RoofKey';
import {payForKey} from './keyCash';
import {shortId} from '../store/bus';
import {isOutfit} from './wardrobe/outfits';
import {FitStage} from '../ui/FitStage';
import {playableCharacter} from '../game/castPack';
import {closestCharacter} from '../onfoot/cast';
import {SKINS} from '../game/drivers';
import {loadSettings} from '../game/settings';
import {rememberReward,rewardTabs as tabs,type RewardRoute} from './returnRoute';
type Tab=typeof tabs[number];
const TAB_ICON:Record<Tab,RwIcon>={Tonight:'tonight',Projects:'projects',Cases:'cases',Pass:'pass',Wallet:'wallet'};
type Review={action:Intent;label:string;rev:number;cost:number;product?:Product};
const dollars=(c:number)=>'$'+(c/100).toFixed(2);
const amount=(n:number)=>n.toLocaleString('en-US');
// Nothing is sold where checkout is closed: the public site, the owner's copy, and the iPhone app's first version (owner, 2026-12-28).
// There gems are only ever earned, so a gem price has no dollars beside it. (The app sells through Apple once a server wallet is there.)
const checkoutClosed=()=>IOS_APP?!authority():CONFIG.closed;
const gems=(n:number)=>n.toLocaleString('en-US')+' gems'+(checkoutClosed()?'':' · ≈'+dollars(n));
const pt=(t:number)=>new Date(t).toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric',timeZone:'America/Los_Angeles'});
const dm=(t:number)=>new Date(t).toLocaleDateString('en-US',{month:'short',day:'numeric',timeZone:'America/Los_Angeles'});
const goalList=(Object.keys(GOALS) as Goal[]).filter(g=>!STREETS_CLOSED || g!=='lot57');
/** what the Garage shows on a card or a car of its own */
const inGarage=(id:string)=>id===TEMPESTA.item||id==='aurora_wrap'||id==='oc_vespera'||id===HALO.item;
// a car's power and top speed as its garage card has them (cars.ts figures(), worked out from the physics): "819 hp, 232 mph"
// stood here as text until 2026-12-21, when the cars got quicker and the line did not
const cardLine=(game:Game,id:string)=>{const f=game.garageInfo.find(c=>c.id===id)?.figures;return f?amount(f.hp)+' hp, '+f.topMph+' mph':'';};
/** how the OC Halo drives for this player (haloDrive.ts): the same two sentences as its garage card */
const haloHow=(game:Game)=>haloSpeed(game.profile.p.vehicles,id=>carById(id).name,CAR_MILES);
const haloLine=(game:Game)=>{const h=haloHow(game);return h.now+'. '+h.next;};
// (what gems buy, in full: the OC Halo's body is a cosmetic licence like the others; the Tempesta comes from cases alone, and the pages of those say so.
// `cases`: this player may buy cases; to anyone else the line says how they are earned instead of naming them among what gems buy)
const gemTerms=(cases:boolean)=>{
  const buys=['cosmetic licences',...(LUNA.on?['one character, Luna']:[]),...(ROOFTOP_KEY.on?['one place key']:[]),...(cases?['cases']:[])],last=buys.pop()!;
  return (checkoutClosed()?'Gems are earned by playing. ':'Gem values use 1¢ each for comparison. Pack rates vary. ')+'Gems buy '+(buys.length?buys.join(', ')+' and '+last:last)+', nothing else. '+(cases?'':'Cases are earned: one at 3 weekly goals, one at 6. ')+'No cash value or trading.';
};
// A case can also hold a car and a character (Luna), so a page that sells or opens one says that instead (review 2026-12-23).
const caseTerms=()=>(checkoutClosed()?'':'Gem values use 1¢ each for comparison. Pack rates vary. ')+'Cosmetics, '+(ROOFTOP_KEY.on?'one place key':'')+(LUNA.on?(ROOFTOP_KEY.on?', ':'')+'one character, Luna, ':ROOFTOP_KEY.on?' ':'')+(HALO.on?'and two cars, the Tempesta and the OC Halo':'and one car, the Tempesta')+'. No cash value or trading.';
const code=(r:Review)=>r.product?.id||('item' in r.action?r.action.item:r.action.type);
// The Tempesta's disclosure (owner, 2026-12-17 and 2026-12-23; CLAUDE.md "Never sell power"): before every case purchase and
// open, its exact chance on the next case, the real-money cost, and that no number of cases is sure to bring it.
// `buy`: this player may buy cases (US, 13+, checkout open); otherwise earned cases only.
// Prices and Style Credits come from the rules (CASE_PRICES, BONUSES), never typed in here (review 2026-12-21, S6).
const ONE=CASE_PRICES[1];
// The free route, as the code counts it: weekly goals 3 and 6 each give an earned case.
export function tempestaFree(buy:boolean){
  return 'Free cases: weekly goals 3 and 6 each give one, so two a week.'+(buy?' Earned gems open cases too, at '+ONE+' gems each.':'');
}
// The cases issued before 2026-12-23 that this player still holds, and what they are sure to bring (rules.ts oldSure). Empty without one.
function oldStock(s:Ledger){
  const {n,...sure}=oldSure(s), one=n===1;
  const what=[sure.tempesta?'the Tempesta':'',sure.ultra?'an Ultra item':'',sure.epic&&!sure.tempesta&&!sure.ultra?'an Epic item or better':''].filter(Boolean);
  if(!n)return '';
  if(what.length)return (one?'The old case you hold is':'The '+n+' old cases you hold are')+' sure to bring '+what.join(' and ')+'. Open '+(one?'it':'them')+' before you get more.';
  return one?'One case you hold came with the old rules and keeps them. It isn\u2019t sure to bring any item.':n+' cases you hold came with the old rules and keep them. They aren\u2019t sure to bring any item.';
}
export function TempestaOdds({s,buy,review=false}:{s:Ledger;buy:boolean;review?:boolean}){
  const {tempesta:t,old}=quote(s);
  if(t.owned){
    const text='No case can bring it again. On a case its share goes to the Epic items you don\u2019t own, or '+BONUSES[TEMPESTA.tier]+' Style Credits once you own them all.';
    return <section className="ur-tempesta" data-tempesta="owned" role="group" aria-label="Tempesta odds">
      <p className="ur-sr" data-tempesta-sr>{'Tempesta, Epic: in your garage. '+text}</p>
      <div aria-hidden="true"><ItemArt i={item(TEMPESTA.item)}/><b>Tempesta · Epic · in your garage</b>
      <p>{text}</p></div></section>;
  }
  const pack=topUp(s,ONE), figure=pct(t.bp), rest=' on the next case'+(t.forced?': the old promise it came with':'');
  const money=pack?'one '+dollars(pack.product.cents)+' gem pack covers it with your balance':'covered by your balance';
  // (the tier's share is what never moves: the Tempesta's own rises as the other Epics are owned, so "the same odds" would be untrue here)
  const never='every '+(old?'new ':'')+'case has the same '+ODDS[TIERS.indexOf(TEMPESTA.tier)]/100+'% for an Epic, and no number of '+(old?'new ':'')+'cases is sure to bring it';
  // A case issued before 2026-12-23 keeps the rules it came with (rules.ts oldCase); one from before the Tempesta joined can't
  // drop it; a live guest needs an account to earn cases (M2).
  const next=s.cases[0];
  const notes=[
    old?(oldSure(s).tempesta?oldStock(s):'Your next case keeps the old rules it came with.')+' A case you get now: '+pct(quote({...s,cases:[]}).tempesta.bp)+', no guarantee.':'',
    !t.forced&&next&&!next.pool[TEMPESTA.tier]?.includes(TEMPESTA.item)?'Your next case can\u2019t bring it: it was issued before the Tempesta joined the cases.':'',
    casesNeedAccount()?'Your cases are kept on your account: sign in (free) to earn them.':'',
  ].filter(Boolean);
  const free=tempestaFree(buy), once='It comes once: after that, no case can bring it again.';
  const extra=[review?free:'',review?once:'',...notes].filter(Boolean);
  const label='Tempesta, Epic, rarity 3 of 4. Chance '+figure+rest+'. '+(buy?'One case: '+gems(ONE)+', '+money+'.':checkoutClosed()?'Cases are earned free.':'Earned cases only for you. Paid cases are US only, ages 13+.')+
    ' No guarantee: '+never+'. Never sold directly for money, gems or credits.';
  // The card: the chance, the cost, the free route and "no guarantee" stay on screen without a tap; only the explanations
  // sit in "How it works". The screen-reader sentence above carries the whole disclosure.
  return <section className="ur-tempesta" data-tempesta={t.forced?'due':'open'} role="group" aria-label="Tempesta odds">
    <p className="ur-sr" data-tempesta-sr>{[label,...extra].join(' ')}</p>
    <div aria-hidden="true" className="ur-t">
      <div className="ur-t-head">{!review&&<img src={tempestaPic} alt=""/>}<b>Tempesta</b><span className="ur-chip" data-rank="epic">Epic · tier 3 of 4</span></div>
      <p className="ur-t-chance"><span data-tempesta-chance><em>{figure}</em>{rest}</span></p>
      <div className="ur-t-tiles">
        <div className="ur-stat ur-stat-wide" data-tempesta-cost>
          <Rw name="cases" size={22}/><small>One case</small>
          {buy?<><b>{amount(ONE)} gems</b><span className="ur-fig">≈{dollars(ONE)}</span><span>{money}</span></>
            :<><b>{checkoutClosed()?'Free':'Earned only'}</b><span>{checkoutClosed()?'You earn it by driving':'Paid cases are US only, ages 13+'}</span></>}
        </div>
        <div className="ur-stat" data-tempesta-never><Rw name="dice" size={22}/><small>Guarantee</small><b>None{old?' on a new case':''}</b><span>{'Every '+(old?'new ':'')+'case has the same '+ODDS[TIERS.indexOf(TEMPESTA.tier)]/100+'% for an Epic'}</span></div>
        <div className="ur-stat"><Rw name="gift" size={22}/><small>Free route</small><b>Earned cases</b><span>Weekly goals 3 and 6 each give one</span></div>
      </div>
      {notes.map((x,i)=><p key={i} className="ur-t-note" data-tempesta-note>{x}</p>)}
      <p className="ur-t-foot">Cases only · never sold directly for money, gems, Style Credits or cash.</p>
    </div>
    <details className="ur-how"><summary>How it works</summary>
      <p>{free}</p>
      <p>{once}</p>
      <p>No number of {old?'new ':''}cases is sure to bring it. {checkoutClosed()?'Every case rolls the same odds.':'Bought and earned cases roll the same odds; spending never changes them.'}</p>
    </details>
  </section>;
}
function Odds({s,review=false,buy=false}:{s:Ledger;review?:boolean;buy?:boolean}){
  const {rows,old}=quote(s), fresh=quote({...s,cases:[]}).rows;
  const next=s.cases[0], waiting=oldStock(s);
  // A case keeps the items and odds it was issued with, so with an older one in stock the case being bought has its own table.
  const older=!!next&&rows.some((r,i)=>r.bp!==fresh[i].bp||r.items.join()!==fresh[i].items.join());
  const joined=newerItems(s).filter(i=>i!==TEMPESTA.item); // (the Tempesta's card has its own note)
  const table=(list:typeof rows)=>list.map(r=><div key={r.tier} data-rank={r.tier} style={{'--share':r.bp/100+'%'} as CSSProperties}><b><Rarity tier={r.tier}/><strong>{r.bp/100+'%'}</strong></b>
      <span>{r.bonus?<i className="ur-item"><img src={coin} alt=""/>{r.bonus+' Style Credits'}</i>:r.items.map((i,k)=><span key={i}>{k?' ':''}<i className={'ur-item'+(i===TEMPESTA.item?' ur-item-star':'')}><ItemArt i={item(i)}/>{item(i).name+' '}<em>{pct(r.bp/r.items.length)}</em></i></span>)}</span></div>);
  return <section className="ur-odds">
    <small className="ur-label">Exact odds · next case</small>
    {table(rows)}
    {joined.length>0&&<p className="ur-fine" data-older-case>Your next case can{'\u2019'}t bring {joined.map(i=>item(i).name).join(', ').replace(/, ([^,]*)$/,joined.length>2?', or $1':' or $1')}: it was issued before {joined.length>1?'they':joined[0]===LUNA.item?'she':'it'} joined.</p>}
    {older&&<><small className="ur-label" data-new-case>Exact odds · a new case</small>
      <p className="ur-t-note">Your next case is an older one and keeps the items and odds it came with. A case you get now holds these, at these odds; what you win first drops out, and you see its exact odds again before you open it.</p>
      {table(fresh)}</>}
    {review&&<TempestaOdds s={s} buy={buy} review/>}
    <KeyOdds s={s}/>
    <aside className="ur-plain" aria-label="No guarantees" data-no-guarantee>
      <b><Rw name="dice" size={20}/>No guarantees</b>
      <p>Every {old?'new ':''}case rolls the same {ODDS.map(v=>v/100).join(' / ')} %, and no number of {old?'new ':''}cases is sure to bring any item. Want one for certain? Everything but the Tempesta has its own direct price.</p>
      {waiting&&<p data-old-cases>{waiting}</p>}
    </aside>
    {review?<>
    <ul className="ur-prices" aria-label="Case prices">
      {!checkoutClosed()&&<><li><small>One case</small><b>{amount(ONE)} gems</b><span>≈{dollars(ONE)}</span></li>
      <li><small>Ten cases</small><b>{amount(CASE_PRICES[10])} gems</b><span>≈{dollars(CASE_PRICES[10])}</span></li></>}
      {next&&<li><small>Next in line</small>{next.source==='earned'?<b>Earned free</b>:next.source==='starter'?<b>{checkoutClosed()?'Yours already':'In the $2.99 starter pack'}</b>:<><b>{amount(next.cost)} gems</b>{!checkoutClosed()&&<span>≈{dollars(next.cost)}</span>}</>}</li>}
    </ul>
    <p className="ur-fine">{next?'Opening costs $0.00. ':''}{caseTerms()}</p>
    <details className="ur-how"><summary>How a case works</summary>
      <p>{checkoutClosed()?'Every case rolls the same odds.':'Earned and bought cases roll the same odds, and spending never changes them.'} A tier’s share splits evenly over its items you don’t own; a completed tier gives Style Credits. You have {s.cases.length} unopened.</p>
    </details></>:<p className="ur-fine">{checkoutClosed()?'You see the odds again before you open one.':'Review costs and odds before each purchase or open.'}</p>}
  </section>;
}
function offer(p:Product,s:Ledger,now:number){
  switch(p.kind){
    case 'club':return 'Monthly · 40 gems each day you sign in, no ads during membership and a wrap each month. Keep the wraps after cancellation. This month · '+item(clubWrap(now)).name+'.';
    case 'pass':return 'One season through '+pt(SEASON_END-1)+' PT. No renewal. Receive all premium rewards through your current level immediately.';
    case 'starter':return 'Once per account · 500 gems, the exclusive First Light wrap and one After Hours Case. US only, ages 13+; under 18 a parent or guardian must agree.';
    case 'pack':return s.firstPack?'One-time top-up.':'First gem pack · '+FIRST_PACK_PERCENT+'% extra, '+(p.gems*FIRST_PACK_PERCENT/100)+' bonus gems.';
  }
}
export function ProfileMedal(){
  const [,refresh]=useState(0);
  useEffect(()=>onUltra(()=>refresh(v=>v+1)),[]);
  const s=wallet(),id=s.equipped.award;
  const medal=ITEMS.find(i=>i.slot==='award'&&i.id===id&&s.owned.includes(i.id));
  return medal?<p className="ur-medal" data-pass-badge={id}><span aria-hidden="true" style={{color:medal.hex}}>◆</span> {medal.name} · California Nights</p>:null;
}
export function Rewards({game,back,signIn,initial}:{initial?:RewardRoute|null;game:Game;back:()=>void;signIn:()=>void}){
  const noShop=checkoutClosed();
  const [,bump]=useState(0),[tab,setTab]=useState<Tab>(initial?.tab??'Tonight'),[focus,setFocus]=useState(initial?.item??''),
    [review,setReview]=useState<Review|null>(null),[busy,setBusy]=useState(false),[note,setNote]=useState(''),
    [agreed,agree]=useState(false),[parent,approve]=useState(false);
  const [applePrice,setPrice]=useState<string|null>(null);
  useEffect(()=>{
    const client=authority(),p=review?.product;
    let valid=true;setPrice(null);
    if(client&&p)void client.price(p.id).then(amount=>{if(valid)setPrice(amount);}).catch(()=>{});
    return ()=>{valid=false;};
  },[review]);
  const [expanded,setExpanded]=useState(false);
  const positions=useRef<Record<string,number>>(initial?{[initial.tab]:initial.from,[initial.tab+'/'+initial.item]:initial.scroll}:{});
  const trigger=useRef<Record<string,string>>({});
  const top=useRef<HTMLDivElement>(null),lock=useRef(false);
  const s=wallet(),ctx=context(),cal=calendar(ctx.now),goals=s.goals[cal.week]||[],count=goals.length;
  const pass=s.seasons[SEASON]||{premium:false,level:0},club=clubActive(s,ctx.now);
  const owned=(id:string)=>s.owned.includes(id), bank=walletStatus();
  const inspect=focus?item(focus):null;
  const arrived=!!initial?.to&&(!focus||focus===initial.item);   // where another page opened it: Back is that page
  const eligible=(i:Item)=>available(i.id,ctx)&&!s.retired.includes(i.id);
  const canOpen=ctx.garage&&ctx.wardrobe&&!ctx.off?.includes('cases');
  const paid=review?.action.type==='payment'||review?.action.type==='cases'||review?.action.type==='buy'||review?.action.type==='bundle';
  const caseReview=review?.action.type==='cases'||review?.action.type==='open'||review?.product?.kind==='starter';
  const buyCases=!noShop&&allowedCases(ctx)&&!ctx.off?.includes('checkout'),terms=gemTerms(buyCases);
  useEffect(()=>{
    const off=onUltra(()=>bump(v=>v+1));
    const id=setInterval(()=>{checkClub();bump(v=>v+1);},30000);
    funnel('view','rewards');
    return ()=>{off();clearInterval(id);};
  },[]);
  const place=focus?tab+'/'+focus:tab;
  const inWallet=tab==='Wallet' && !focus && !review;
  const historyPanel=useRef<HTMLDetailsElement>(null);
  function showHistory(){
    const panel=historyPanel.current;
    if(!panel)return;
    panel.open=true;
    panel.querySelector('summary')?.focus({preventScroll:true});
    panel.scrollIntoView({block:'start'});
  }
  const revealing=tab==='Cases'&&!!s.reveal&&!focus;
  function keepPlace(){
    if(review||!top.current||revealing)return;
    positions.current[place]=top.current.scrollTop;
    if(document.activeElement instanceof HTMLElement && document.activeElement.dataset.look){
      trigger.current[place]=document.activeElement.dataset.look;
    }
  }
  useLayoutEffect(()=>{
    const node=top.current;
    if(!node)return;
    const root=!review&&!revealing;
    node.scrollTop=root?(positions.current[place]||0):0;
    const from=trigger.current[place];
    const matches=from&&root?Array.from(node.querySelectorAll<HTMLElement>('[data-look]')).filter(b=>b.dataset.look===from):[];
    const target=matches.find(b=>b.getBoundingClientRect().top>=node.getBoundingClientRect().top-1)??matches[0];
    (target||node).focus({preventScroll:true});
  },[place,review,revealing]);
  function up(){
    if(busy)return;
    if(review)go(tab,focus);
    else if(focus&&!arrived)go(tab);
    else if(revealing)void act({type:'dismiss'});
    else back();
  }
  function preview(i:Item){
    rememberReward({tab,item:i.id,from:positions.current[tab]||0,scroll:top.current?.scrollTop||0,root:initial?.root,to:initial?.to});
    back();previewUltra(i.id);
  }
  function go(t:Tab,detail=''){
    if(busy)return;
    keepPlace();
    if(review)funnel('cancel',code(review));
    setReview(null);setFocus(detail);setNote('');setTab(t);
  }
  function ask(action:Intent,label:string,cost=0,product?:Product){
    keepPlace();
    const r={action,label,cost,rev:s.revision,product};
    funnel('review',code(r));
    agree(false);approve(false);setNote('');setReview(r);
  }
  async function act(action:Intent,rev=s.revision){
    if(lock.current)return;
    lock.current=true;setBusy(true);setNote('');
    try{
      const send=(id?:string)=>submit(action,rev,id,{parentApproved:parent,agreed});
      if(action.type==='cash')await payForKey(ROOFTOP_KEY.cash,{cash:()=>game.profile.p.credits,settle:()=>game.profile.save()},shortId(20),send);
      else await send();
      checkClub();
      if(review)funnel('complete',code(review));
      setReview(null);
      if(action.type==='payment'||action.type==='cases'||action.type==='bundle')setNote(noShop?'Saved to your collection.':DEMO_STORE?'Test complete. See Wallet for the receipt.':'Done. See Wallet for the receipt.');
      if(action.type==='pin')setNote(action.item?'Milestones assigned.':'Project paused. Your discount is saved.');
      if(action.type==='open'||action.type==='dismiss')setFocus('');
    }catch(e){
      const msg=e instanceof Error?e.message:'Try again.';
      setNote(msg);setReview(null);
      if(authority())void reloadWallet();
    }finally{lock.current=false;setBusy(false);}
  }
  function tile(i:Item){
    const have=owned(i.id),on=have&&s.equipped[i.slot]===i.id;
    return <button key={i.id} className="ur-tile" data-rank={i.tier} data-look={i.id} onClick={()=>go(tab,i.id)}>
      <ItemArt i={i}/>{i.tier&&<Rarity tier={i.tier}/>}
      <span><b>{i.name}</b><small className="ur-kind">{slotName(i)}</small></span>
      {have?<small className="ur-have"><Rw name="check" size={15}/>{on?'Equipped':'Owned'}</small>:
        <small className="ur-price">{i.caseOnly?'Cases only · not sold directly':i.gems?<><img src={diamond} alt=""/><span>{amount(price(s,i.id))}<span className="ur-sr"> gems</span>{!noShop&&<> · ≈{dollars(price(s,i.id))}</>}</span></>:<><img src={coin} alt=""/><span>{i.credits} Style Credits</span></>}</small>}
    </button>;
  }
  const toReview=(p:Product)=>ask({type:'payment',product:p.id},p.name,0,p);
  function product(p:Product){
    const done=p.kind==='club'?club:s.starter;
    if(noShop&&!done)return null;       // (nothing to buy here, so nothing about it)
    return <OfferCard key={p.id} p={p} now={ctx.now} state={done?p.kind==='club'?'Active until '+pt(s.clubUntil):'Owned':''}
      renews={s.clubRenew} disabled={p.kind==='starter'&&!canOpen} look={id=>go(tab,id)} buy={toReview}/>;
  }
  function toNext(){
    const row=top.current?.querySelector<HTMLElement>('.ur-level[data-at="next"]');
    row?.scrollIntoView({block:'center'});
    row?.querySelector<HTMLElement>('button')?.focus({preventScroll:true});
  }
  function confirm(r:Review){
    const {product:p,label,cost}=r,renew=p?.kind==='club',short=topUp(s,cost);
    const links=authority()?.club;
    const requiresAge=paid && !ctx.age, adult=r.action.type==='cases'||p?.kind==='starter';
    const invalid=paid&&(ctx.age<13||(adult&&!allowedCases(ctx))||(!!p&&ctx.country!=='US'));
    const stale=s.revision!==r.rev;
    return <>
      <Rarity id={'item' in r.action?r.action.item:''}/><h2>{label}</h2>
      {p&&<><h3>{applePrice||dollars(p.cents)}{renew?' monthly':''}</h3><p>{offer(p,s,ctx.now)}</p></>}
      {/* (a real-money product only: an earned-gem spend never had a charge to disclaim, review 2026-12-16) */}
      {(r.action.type==='buy'||r.action.type==='redeem')&&r.action.item===HALO.item&&<p data-halo-speed>{haloLine(game)} Looks only: buying it adds no speed. {haloHow(game).where}</p>}
      {p?<p>{DEMO_STORE&&'Test only. No real charge. '}{caseReview?caseTerms():terms}</p>:paid&&<p>{caseReview?caseTerms():terms}</p>}
      {cost>0&&<p>Use {gems(cost)} · Balance {s.gems} → {Math.max(0,s.gems-cost)}</p>}
      {caseReview&&<Odds s={s} review buy={buyCases}/>}
      {caseReview&&paid&&!noShop&&<p>Paid cases require a US account, ages 13+; under 18 a parent or guardian must agree. Cases can also be earned without a purchase.</p>}
      {renew&&<section><p>Apple bills $4.99 at confirmation and monthly until cancelled. Renews automatically at the same price within 24 hours of the end of the term. Cancel at least 24 hours before renewal under Settings → Apple Account → Subscriptions. Access continues through the paid term.{DEMO_STORE&&' In this test, cancel in Wallet. No real renewal.'}</p>
        {links?.privacy&&<p><a href={links.terms}>Terms of use</a> <a href={links.privacy}>Privacy</a> <a href={links.manage}>Manage membership</a></p>}
        <label><input type="checkbox" checked={agreed} onChange={e=>agree(e.target.checked)}/> I agree to automatic renewal at $4.99 per month.</label></section>}
      {stale?<p>Wallet changed. Return and review the updated terms.</p>:
       short&&noShop?<p>Earn {cost-s.gems} more gems by playing.</p>:
       requiresAge&&!authority()?<form onSubmit={e=>{
         e.preventDefault();const v=new FormData(e.currentTarget);
         try{recordAge(Number(v.get('year')),Number(v.get('month')),String(v.get('country')));setNote('');}
         catch(err){setNote(String(err));}
       }}>
        <p>When were you born? Only your age group and store country are kept, on this device.</p>
        <input name="month" type="number" placeholder="Month" aria-label="Month" required min="1" max="12"/>
        <input name="year" type="number" placeholder="Year" aria-label="Year" required min="1900" max={new Date().getFullYear()}/>
        <select required name="country" aria-label="Storefront region" defaultValue=""><option value="">Storefront region</option><option value="US">United States</option><option value="BE">Belgium</option><option value="other">Other region</option></select><button>Continue</button>
       </form>:
       invalid?<p>{adult?'Case purchases require a US account, ages 13 and over. You can still earn free cases.':(noShop?'Spending gems is for ages 13 and over.':'Purchases are for ages 13+. '+(DEMO_STORE?'Test packs':'Gem packs')+' are limited to the US.')}</p>:
       p&&authority()&&(!applePrice||(renew&&!links?.privacy))?<p>The App Store isn’t available right now. Nothing was charged.</p>:
       (p||adult)&&(noShop||(CONFIG.live&&!authority()))?<p>Checkout is closed right now.</p>:
       (p||adult) && !ctx.signedIn?<><p>Sign in first. Your guest progress stays here when you switch accounts.</p><button onClick={signIn}>Store sign-in</button></>:
       short?<><p>Short by {cost-s.gems} gems. The smallest sufficient pack is {short.product.name} for {dollars(short.product.cents)}{short.bonus?' plus '+short.bonus+' bonus gems':''}. You would have {short.leftover} left. You can keep playing for free.</p><button onClick={()=>go('Wallet')}>See packs</button></>:
       <>
        {paid&&ctx.age<18&&<label><input type="checkbox" checked={parent} onChange={e=>approve(e.target.checked)}/> My parent or guardian agrees to this purchase.</label>}
        <button data-confirm className="ur-main" disabled={busy||!!bank||!!(renew&&!agreed)||!!(paid&&ctx.age<18&&!parent)} onClick={()=>void act(r.action,r.rev)}>
          {busy?'Working…':r.action.type==='open'?'Open now · $0.00':paid?(noShop?'Use gems':DEMO_STORE?'Confirm test purchase':'Confirm purchase'):'Confirm'}
        </button>
       </>}
      <button onClick={()=>go(tab,focus)} disabled={busy}>Cancel</button>
    </>;
  }
  function detail(i:Item){
    if(i.caseOnly)return <>
      <div className="ur-kicker"><Rarity tier={i.tier}/><small>car</small></div><h2>{i.name}</h2>
      <div className="ur-show"><ItemArt i={i}/></div>
      <p>{owned(i.id)||game.profile.p.vehicles.includes(TEMPESTA.car)?'In your garage. It’s yours for good.':'The fastest car you can earn: '+cardLine(game,TEMPESTA.car)+'. It comes only from After Hours Cases, at Epic: '+CASE_WAYS.replace('free or','free, or')+'. No number of '+(quote(s).old?'new ':'')+'cases is sure to bring it.'}</p>
      <button onClick={()=>preview(i)}>See it in the Garage</button>
      <TempestaOdds s={s} buy={buyCases} review/>
      <button onClick={()=>go('Cases')}>Cases</button>
      <button onClick={()=>go(tab)}>Back to {tab}</button>
    </>;
    if(i.slot==='character')return <>
      <div className="ur-kicker"><Rarity tier={i.tier}/><small>character</small></div><h2>{i.name}</h2>
      <img className="ur-face" src={lunaFace} alt=""/>
      <button onClick={()=>preview(i)}>See her in the Character menu</button>
      {owned(i.id)?<p>Yours for good. Choose her in the Character menu.</p>:<>
        <p data-luna-chance>From After Hours Cases, Epic, tier 3 of 4. {lunaChance()}. No number of {quote(s).old?'new ':''}cases is sure to bring her. Or get her directly.</p>
        <button className="ur-main" onClick={()=>ask({type:'buy',item:i.id},i.name,price(s,i.id))}>Get directly · {gems(price(s,i.id))}</button>
        <button disabled={s.styleCredits<i.credits} onClick={()=>ask({type:'redeem',item:i.id},i.name+' for '+i.credits+' Style Credits')}>Redeem · {i.credits} Style Credits</button>
        <button onClick={()=>go('Cases')}>Cases</button></>}
      <p className="ur-fine">Looks only: she drives the same as everyone.</p>
      <button onClick={()=>go(tab)}>Back to {tab}</button>
    </>;
    if(i.id===HALO.item)return <>
      <div className="ur-kicker"><Rarity tier={i.tier}/><small>car</small></div><h2>{i.name}</h2>
      <img className="ur-car" src={SHIPPED[HALO.item]} alt=""/>
      <p data-halo-speed>{haloLine(game)}</p>
      <button onClick={()=>preview(i)}>See it in the Garage</button>
      {owned(i.id)?<p>Yours for good. Drive it from the Garage.</p>:<>
        <p data-halo-chance>From After Hours Cases, Epic, tier 3 of 4. {epicChance(i.id)}. No number of {quote(s).old?'new ':''}cases is sure to bring it. Or get it directly.</p>
        <button className="ur-main" onClick={()=>ask({type:'buy',item:i.id},i.name,price(s,i.id))}>Get directly · {gems(price(s,i.id))}</button>
        <button disabled={s.styleCredits<i.credits} onClick={()=>ask({type:'redeem',item:i.id},i.name+' for '+i.credits+' Style Credits')}>Redeem · {i.credits} Style Credits</button>
        <button onClick={()=>go('Cases')}>Cases</button></>}
      <p className="ur-fine">Looks only: gems and cases add no speed. {haloHow(game).where}</p>
      <button onClick={()=>go(tab)}>Back to {tab}</button>
    </>;
    if(i.id===ROOFTOP_KEY.item)return <>
      <div className="ur-kicker"><Rarity tier={i.tier}/><small>place key</small></div><h2>{i.name}</h2>
      <div className="ur-show"><ItemArt i={i}/></div>
      <KeyDetail s={s} cash={game.profile.p.credits} age={ctx.age} busy={busy||!!bank}
        onGems={()=>ask({type:'buy',item:i.id},i.name,price(s,i.id))}
        onCredits={()=>ask({type:'redeem',item:i.id},i.name+' for '+i.credits+' Style Credits')}
        onCash={()=>ask({type:'cash',item:i.id},i.name+' for '+ROOFTOP_KEY.cash.toLocaleString('en-US')+' cash')}/>
      <button onClick={()=>go(tab)}>Back to {tab}</button>
    </>;
    const have=owned(i.id),on=s.equipped[i.slot]===i.id,amount=price(s,i.id);
    const external=['outfit','arrival','body'].includes(i.slot)||i.id==='aurora_wrap';
    return <>
      <div className="ur-kicker">{i.tier?<Rarity tier={i.tier}/>:<small>{i.kind}</small>}<small>{slotName(i)}</small></div><h2>{i.name}</h2>
      {(i.slot==='award'||external)&&<div className="ur-show"><ItemArt i={i}/></div>}
      {external?<button onClick={()=>preview(i)}>Preview {i.slot==='outfit'?'in Wardrobe':i.slot==='arrival'?'Crew Arrival':'in Garage'}</button>:
        <FinishPreview game={game} id={i.id}/>}
      {i.slot==='outfit'&&have?<p>Use Wardrobe to fit or remove individual pieces.</p>:i.id==='oc_vespera'&&!game.ownerMode&&!game.profile.p.vehicles.includes('rossini-corsa')?<p>The OC Vespera appearance needs the Tempesta: it comes only from After Hours Cases, {CASE_WAYS}.</p>:have?<button className="ur-main"  disabled={busy} onClick={()=>void act({type:'equip',item:on?'':i.id,slot:i.slot})}>{on?'Remove':'Equip'}</button>:
        <>
          {i.kind==='project'&&<section><h3>{s.projects[i.id]?.applied||0} milestones applied</h3>
            <p>Each milestone takes 100 gems off this item. Pausing keeps your progress. Pinning applies the {s.milestones} you have banked.</p>
            <button onClick={()=>void act({type:'pin',item:s.pinned===i.id?'':i.id})}>{s.pinned===i.id?'Pause project':'Pin project'}</button>
          </section>}
          {i.gems>0&&<button className="ur-main" onClick={()=>ask({type:'buy',item:i.id},i.name,amount)}>{i.kind==='project'?'Finish':'Get directly'} · {gems(amount)}</button>}
          {i.credits>0&&<button disabled={s.styleCredits<i.credits} onClick={()=>ask({type:'redeem',item:i.id},i.name+' for '+i.credits+' Style Credits')}>Redeem · {i.credits} Style Credits</button>}
        </>}
      <button onClick={()=>go(tab)}>Back to {tab}</button>
    </>;
  }
  const choices=goalList.filter(k=>!goals.includes(k));
  const caseItems=ITEMS.filter(i=>i.kind==='case'),collection=caseItems.filter(i=>owned(i.id)).length;
  const next=count<3?3:count<5?5:count<6?6:10,left=next-count;
  // where the week's goals pay, on the bar itself
  const stops:{at:number;icon:RwIcon}[]=[{at:3,icon:'cases'},{at:5,icon:'gem'},{at:6,icon:'cases'}];
  const freeAt=count<3?3:6, freeDone=count>=6;
  const rotation=featured(ctx.now).filter(eligible);
  function body(){
    if(review)return confirm(review);
    if(inspect)return detail(inspect);
    if(tab==='Tonight')return <>
      <div className="ur-hero" data-next={next}>
        {next===5?<WalletGem/>:<img src={closed} alt=""/>}
        <small>Weekly goals · {count} of 10</small>
        <h2>{count>=6?'California Nights':next===5?'25 Ultra Gems':'After Hours Case'}</h2>
        <p>{count>=6?'Weekly cases earned. See Pass for your remaining levels.':left+' more '+(left===1?'goal':'goals')+(next===5?'':', and a style milestone with it')}</p>
        <div className="ur-run"><progress value={count} max={10} aria-label={count+' of 10 weekly goals'}/>
          <ol className="ur-stops" aria-hidden="true">{stops.map(x=><li key={x.at} data-at={count>=x.at?'done':x.at===next?'next':'ahead'} style={{left:x.at*10+'%'}}><i><Rw name={count>=x.at?'check':x.icon} size={16}/></i>{x.at}</li>)}</ol></div>
      </div>
      <div className="ur-columns"><section>
        <div className="ur-cardhead"><h3>Choose your next drive</h3><span className="ur-tag"><Rw name="calendar" size={15}/>Through {dm(cal.nextWeek-1)} PT</span></div>
        {(expanded||!choices.length?goalList:choices.slice(0,3)).map(k=><div key={k} className={'ur-goal'+(goals.includes(k)?' done':'')}><Rw name={GOAL_ICON[k]} size={22}/><span>{GOALS[k]}</span><b>{goals.includes(k)?<><Rw name="check" size={16}/><span className="ur-sr">done</span></>:'0 / 1'}</b></div>)}
        {!!choices.length&&<button className="ur-more" aria-expanded={expanded} onClick={()=>setExpanded(!expanded)}>{expanded?'Show fewer':'All 10 goals'}<Rw name="chev" size={18}/></button>}
        <details className="ur-how"><summary>How to earn gems</summary><p>Three active miles per week earn 15 gems. Finish all three daily challenges for 5. Your first active mile earns 100, mile 50 earns 50, and mile 100 earns 100.</p></details>
      </section><div>
        <section><small>This week</small><h3 className="ur-lead"><Rw name="cases" size={26}/>Play your way</h3>
          <p>Goals 3 and 6 each give a case and a milestone. Goal 5 gives 25 gems. End a manual Free Drive after a full active mile with no crash or wrong-way driving.</p>
          <button className="ur-main" onClick={()=>go('Cases')}>Cases · {s.cases.length} ready</button>
        </section>
        <section><small>{s.milestones} banked milestones</small>
          <h3 className="ur-lead">{s.pinned?<ItemArt i={item(s.pinned)}/>:<Rw name="projects" size={26}/>}{s.pinned?item(s.pinned).name:'Pin a style project'}</h3>
          <p>Each milestone removes 100 gems from the price. Play all the way to free.</p>
          <button onClick={()=>go('Projects',s.pinned)}>View projects</button>
        </section>
      </div></div>
    </>;
    if(tab==='Projects')return <>
      <div className="ur-cardhead ur-first"><h2>In rotation</h2><span className="ur-tag"><Rw name="calendar" size={15}/>Through {dm(cal.nextWeek-1)} PT</span></div>
      <div className="ur-grid" data-lead={rotation.length%2?'':undefined}>{rotation.map(tile)}</div>
      <div className="ur-cardhead ur-first"><h3 className="ur-head">Style projects</h3><span className="ur-tag">{s.milestones} {s.milestones===1?'milestone':'milestones'} banked</span></div>
      <p className="ur-lede"><Rw name="pin" size={22}/><span>Pin a project. 3 and 6 weekly goals each take 100 gems off.</span></p>
      <div className="ur-grid">{ITEMS.filter(i=>i.kind==='project'&&eligible(i)).map(tile)}</div>
      <details className="ur-how ur-alone"><summary>How projects work</summary>
        <p>Goals 3 and 6 each earn a milestone, and each milestone takes 100 gems off the project you pin. With nothing pinned it is banked for the next one.</p><p>{terms}</p></details>
      <h3 className="ur-head">Bundles</h3><div className="ur-grid">
        {BUNDLES.filter(b=>b.items.every(id=>eligible(item(id)))).map(b=>{
          const amount=bundlePrice(s,b.id);
          return <section key={b.id}><small>{b.discount}% off remaining items</small><h3>{b.name}</h3>
            <div className="ur-pair">{b.items.map(id=><ItemArt key={id} i={item(id)}/>)}</div>
            <p>{b.items.map(id=>item(id).name+(owned(id)?' (owned)':'')).join(' + ')}</p>
            {amount?<button onClick={()=>ask({type:'bundle',item:b.id},b.name,amount)}>{gems(amount)}</button>:<b>Owned</b>}
          </section>;
        })}</div>
      <h3 className="ur-head">Your collection</h3><div className="ur-grid">{ITEMS.filter(i=>owned(i.id)&&eligible(i)).map(tile)}</div>
    </>;
    if(tab==='Cases'){
      if(s.reveal){
        const r=s.reveal,g=loadSettings();
        const driver=playableCharacter(g)?.id??closestCharacter(g.presentation,SKINS[Math.max(0,Math.min(SKINS.length-1,g.skin))]);
        return <section className="ur-reveal"><Rarity tier={r.tier}/>
          <div className={r.item&&(isOutfit(r.item)||r.item===LUNA.item)?'ur-worn':r.item===HALO.item?'ur-won':undefined}><img src={opened} alt=""/><img src={closed} alt=""/>{r.item&&isOutfit(r.item)&&<FitStage id={driver} item={r.item}/>}{r.item===LUNA.item&&<FitStage id={LUNA.character}/>}{r.item===HALO.item&&<span className="ur-won-car" role="img" aria-label="The OC Halo" style={{backgroundImage:`url(${SHIPPED[HALO.item]})`}}/>}</div>
          <h2>{r.item?item(r.item).name:r.bonus+' Style Credits'}</h2>
          <p>{r.item===TEMPESTA.item?'The Tempesta is in your garage now. It’s yours for good.':r.item===ROOFTOP_KEY.item?'The roof deck at The Schefller is open to you. Take the lift to R.':r.item===HALO.item?'The OC Halo is yours for good. '+haloLine(game)+' Drive it right away: it’s in your garage.':r.item===LUNA.item?'Luna is yours for good. Choose her in the Character menu.':r.item?'Saved to your collection.':'You completed this tier. Choose a reward in the archive.'}</p>
          <button className="ur-main" onClick={()=>void act({type:'dismiss'})}>Continue</button>
          {r.item&&<button onClick={async()=>{await act({type:'dismiss'});if(wallet().reveal)return;if(inGarage(r.item))preview(item(r.item));else go('Projects',r.item);}}>{inGarage(r.item)?'See it in the Garage':'View reward'}</button>}
        </section>;
      }
      return <>
        <div className="ur-hero ur-case"><img src={closed} alt=""/><small>{collection} of {caseItems.length} collected</small>
          <h2>After Hours Case</h2>{s.cases.length>0&&<p className="ur-case-free">Earn cases free at 3 and 6 weekly goals.</p>}
          <span className="ur-case-n">{s.cases.length} unopened</span></div>
        {!canOpen&&<p>Cases can’t be opened right now. Yours are saved.</p>}
        <div className="ur-actions">
        {s.cases.length>0?<button className="ur-main ur-open" disabled={!canOpen} aria-label="Review open · Free" aria-description={'Open a case: '+s.cases.length+' ready. The exact odds come first'} onClick={()=>ask({type:'open'},'Open one case')}><Rw name="gift" size={22}/><span>Open a case</span><i>×{s.cases.length}</i></button>:
        <button className="ur-goalrow" onClick={()=>go('Tonight')}><Rw name="target" size={22}/><span>{freeDone?'Both free cases earned this week':'Free case at '+freeAt+' weekly goals'}<progress value={Math.min(count,freeAt)} max={freeAt} aria-hidden="true"/></span><b>{Math.min(count,freeAt)} / {freeAt}</b><Rw name="chev" size={18}/></button>}
        {noShop?<p className="ur-fine">Weekly goals 3 and 6 each give a case. This week ends {dm(cal.nextWeek-1)} PT.</p>:<>
        {([1,10] as const).map(n=><button key={n} className="ur-count" disabled={!canOpen||!!ctx.age&&!allowedCases(ctx)} onClick={()=>ask({type:'cases',count:n},n===1?'One case':'Ten cases',CASE_PRICES[n])}>
          <CaseStack n={n}/><b>{n===1?'1 case':'10 cases'}</b><span className="ur-sr"> · </span><span className="ur-cost"><img src={diamond} alt=""/>{amount(CASE_PRICES[n])}<span className="ur-sr"> gems · </span><small>≈{dollars(CASE_PRICES[n])}</small></span></button>)}
        <p className="ur-fine">Paid cases: US, ages 13+ (under 18 with a parent's OK). You review the odds and the cost first.</p>
        </>}
        </div>
        <TempestaOdds s={s} buy={buyCases}/>
        <Odds s={s} buy={buyCases}/>
        <h3 className="ur-head">Choose directly</h3><p className="ur-fine">Collect Aurora and Black Crown to unlock the OC Vespera look. Every case item has a direct price here but one: the Tempesta comes from cases only.</p>
        <div className="ur-grid">{caseItems.filter(eligible).map(tile)}</div>
        <h3 className="ur-head">Style archive</h3><div className="ur-grid">{ITEMS.filter(i=>i.kind==='archive').map(tile)}</div>
      </>;
    }
    if(tab==='Pass'){
      return <PassPage s={s} level={pass.level} has={pass.premium} now={ctx.now} noShop={noShop}
        through={pt(SEASON_END-1)} look={id=>go(tab,id)} buy={toReview} jump={toNext}/>;
    }
    return <>
      <div className="ur-wallet-hero">
        <NightDrive/>
        <WalletGem/>
        <small>{ctx.signedIn?'Account':'Guest'} {DEMO_STORE&&!noShop?'test wallet':'wallet'}</small>
        <h2><b>{amount(s.gems)}</b> Ultra Gems</h2>
        <div className="ur-credit"><img src={coin} alt=""/>{amount(s.styleCredits)} Style Credits</div>
      </div>
      <button className="ur-earn" onClick={()=>go('Tonight')}>
        <Rw name="target" size={22}/>
        <span>Weekly goals</span><span>{count} / {goalList.length}</span><Rw name="chev" size={18}/>
      </button>
      {!noShop&&!ctx.signedIn&&<p className="ur-terms">Sign in at the Store before {DEMO_STORE?'testing':'buying'} a pack. Your guest and account wallets are separate.</p>}
      {!noShop&&<GemPacks s={s} buy={toReview}/>}
      {(!noShop||club||s.starter)&&<><div className="ur-shop-title"><h3>{noShop?'Yours':'Club and starter pack'}</h3>{DEMO_STORE&&!noShop&&<span>Test mode</span>}</div>
      <div className="ur-grid ur-specials">{PRODUCTS.filter(p=>p.kind==='club'||p.kind==='starter').map(product)}</div></>}
      {club&&(authority()?<a href="https://apps.apple.com/account/subscriptions">Manage with Apple</a>:s.clubRenew?<button onClick={()=>ask({type:'cancelClub'},DEMO_STORE?'Cancel test renewal? Your wraps stay.':'Cancel renewal? Your wraps stay.')}>{DEMO_STORE?'Cancel test renewal':'Cancel renewal'}</button>:<p>Renewal cancelled</p>)}
      <p className="ur-terms">{terms} Your guest and account wallets are separate.</p>
      <details className="ur-history" ref={historyPanel}><summary>Transaction history · {s.history.length}</summary>
      {!s.history.length&&<p>No transactions yet.</p>}
      {s.history.slice().reverse().map(h=><section key={h.id}><small>{pt(h.at)} PT{(!noShop||h.cents>0)&&' · '+dollars(h.cents)}</small>
        <b>{h.label}</b><p>{h.gems} gems · {h.credits} Style Credits {h.grants.map(id=>ITEMS.find(i=>i.id===id)?.name).join(' · ')}</p></section>)}</details>
    </>;
  }
  return <div className="overlay center ur-layer">
    <div className="ur" role="dialog" aria-label="Rewards" aria-modal="true" style={rideMasks(game.bodyOn(game.carId)||game.carId)}>
      <RewardDefs/>
      <header>{(!initial?.root||review||focus||revealing)&&<button data-ultra-back onClick={up} disabled={busy}>‹ {review?'Back':revealing||(focus&&!arrived)?tab:initial?.to??'Store'}</button>}<strong>Rewards</strong>
        {(!inWallet||(DEMO_STORE&&!noShop))&&<small className="ur-mode">OC Ultra   /   {DEMO_STORE&&!noShop?'Test mode   ·   No charges':'Play to earn'}</small>}
        {inWallet?<button className="ur-receipt" onClick={showHistory} aria-label="Transaction history">
          <svg width="21" height="21" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
            <path d="M3 11a9 9 0 1 1 2.5 7M3 5v6h6M12 7v5l3.5 2"/>
          </svg>History</button>:<button className="ur-balance" onClick={()=>go('Wallet')} aria-label={s.gems+' gems, '+s.styleCredits+' Style Credits'}>
          <img src={diamond} alt=""/>{amount(s.gems)}<img src={coin} alt=""/>{amount(s.styleCredits)}</button>}</header>
      <nav aria-label="Reward sections" onKeyDown={e=>{
        if(!['ArrowRight','ArrowLeft','Home','End'].includes(e.key))return;
        e.preventDefault();
        const next=e.key==='Home'?0:e.key==='End'?tabs.length-1:(tabs.indexOf(tab)+(e.key==='ArrowRight'?1:-1)+tabs.length)%tabs.length;
        const n=e.currentTarget;
        go(tabs[next]);requestAnimationFrame(()=>n.querySelectorAll('button')[next]?.focus({preventScroll:true}));
      }}>{tabs.map(t=><button key={t} aria-current={t===tab?'page':undefined} aria-description={t==='Cases'&&s.cases.length&&canOpen?s.cases.length+' ready to open':undefined} onClick={()=>go(t)}><Rw name={TAB_ICON[t]} size={22}/>{t}{t==='Cases'&&s.cases.length>0&&canOpen&&<i className="ur-dot" aria-hidden="true"/>}</button>)}</nav>
      <div className="ur-scroll" ref={top} tabIndex={-1}>
        {(bank||note)&&<p role="status">{bank||note} {bank&&<button onClick={()=>void reloadWallet()}>Retry</button>}</p>}
        {body()}
      </div>
    </div>
  </div>;
}
