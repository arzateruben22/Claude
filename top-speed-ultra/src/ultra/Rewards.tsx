import {useEffect,useLayoutEffect,useRef,useState} from 'react';
import type {Game} from '../game/Game';
import {IOS_APP} from '../platform';
import {CONFIG} from '../store/config';
import {onUltra,previewUltra} from './bridge';
import {authority,funnel} from './authority';
import {casesNeedAccount,checkClub,context,recordAge,reloadWallet,submit,wallet,walletStatus} from './wallet';
import {allowedCases,available,BONUSES,BUNDLES,CASE_PRICES,bundlePrice,calendar,clubActive,clubWrap,featured,FIRST_PACK_PERCENT,
  GOALS,GUARANTEE,item,ITEMS,LUNA,newerItems,PASS,POOL,price,PRODUCTS,quote,ROOFTOP_KEY,SEASON,SEASON_END,seasonActive,TEMPESTA,topUp,
  type Goal,type Intent,type Item,type Ledger,type Product} from './rules';
import {FinishPreview} from './FinishPreview';
import tempestaPic from '../ui/assets/cars/rossini-corsa.webp';
import closed from './after-hours-closed.webp';
import opened from './after-hours-open.webp';
import coin from './style-credit.webp';
import diamond from './ultra-gem.webp';
import packs from './ultra-gem-bundle.webp';
import './rewards.css';

import {NightDrive,ClubCrest,WalletGem} from './WalletArt';
import {Rarity} from './Rarity';
import lunaFace from '../ui/assets/cast/luna.webp';
import {lunaChance,pct} from './LunaGate';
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
type Review={action:Intent;label:string;rev:number;cost:number;product?:Product};
const dollars=(c:number)=>'$'+(c/100).toFixed(2);
const amount=(n:number)=>n.toLocaleString('en-US');
const gems=(n:number)=>n.toLocaleString('en-US')+' gems · ≈'+dollars(n);
const pt=(t:number)=>new Date(t).toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric',timeZone:'America/Los_Angeles'});
const goalList=Object.keys(GOALS) as Goal[];
// a car's power and top speed as its garage card has them (cars.ts figures(), worked out from the physics): "819 hp, 232 mph"
// stood here as text until 2026-12-21, when the cars got quicker and the line did not
const cardLine=(game:Game,id:string)=>{const f=game.garageInfo.find(c=>c.id===id)?.figures;return f?amount(f.hp)+' hp, '+f.topMph+' mph':'';};
const terms='Gem values use 1¢ each for comparison. Pack rates vary. '+(ROOFTOP_KEY.on?'Cosmetic licences and one place key only.':'Cosmetic licences only.')+' No cash value or trading.';
const code=(r:Review)=>r.product?.id||('item' in r.action?r.action.item:r.action.type);
// The Tempesta's disclosure (owner, 2026-12-17, the middle route; CLAUDE.md "Never sell power"): before every case
// purchase and open, its exact chance on the next case, its own counter, the case that guarantees it, the real-money
// cost and the most it can take. `buy`: this player may buy cases (US, 13+, checkout open); otherwise earned cases only.
// Prices and Style Credits come from the rules (CASE_PRICES, BONUSES), never typed in here (review 2026-12-21, S6).
const ONE=CASE_PRICES[1];
// What "free through play" takes, as the code counts it (review 2026-12-21, M4): weekly goals 3 and 6 each give an earned
// case, so case 4 needs six of the ten weekly goals in each of two Pacific weeks; three to five goals give one case a week.
export function tempestaFree(buy:boolean){
  return 'Free through play: weekly goals 3 and 6 each give a case, so six of the ten weekly goals in each of two Pacific weeks reach case '+
    TEMPESTA.by+' (the soonest is your second week; three to five goals in a week give one case that week).'+
    (buy?' Earned gems can open cases too, at '+ONE+' gems each.':'');
}
export function TempestaOdds({s,buy,review=false}:{s:Ledger;buy:boolean;review?:boolean}){
  const {tempesta:t}=quote(s),by=TEMPESTA.by;
  if(t.owned){
    const text='It can\u2019t come again as the guaranteed item. On a case its share goes to the Epic items you don\u2019t own, or '+BONUSES[TEMPESTA.tier]+' Style Credits once you own them all.';
    return <section className="ur-tempesta" data-tempesta="owned" role="group" aria-label="Tempesta odds and guarantee">
      <p className="ur-sr" data-tempesta-sr>{'Tempesta, Epic: in your garage. '+text}</p>
      <div aria-hidden="true"><b>Tempesta · Epic · in your garage</b>
      <p>{text}</p></div></section>;
  }
  const more=Math.max(0,t.in-s.cases.length),cost=ONE*more,pack=topUp(s,cost);
  const money=more?gems(cost)+(pack?', or one '+dollars(pack.product.cents)+' gem pack with your balance':', covered by your balance'):'$0.00: your unopened cases reach it';
  const figure=t.forced?'100%':pct(t.bp), rest=t.forced?' on the next case: its guarantee':' on the next case';
  const chance=figure+rest;
  const casesWord=t.in===1?'case':'cases', stock=Math.min(s.cases.length,t.in);
  const most=buy?'Most it can take: '+t.in+' more '+casesWord+(s.cases.length?' ('+stock+' already in your stock)':'')+' · '+money+'.'
    :'Earned cases only for you: at most '+t.in+' more earned '+casesWord+'. Paid cases are US only, ages 13+.';
  // The extra lines a review carries: how free play reaches it; that it comes once (a ten-case buy past the guarantee
  // buys no second chance at it, S7); an older case that can't drop it at random (S8); a live guest's account need (M2).
  const next=s.cases[0], old=!t.forced&&!!next&&!next.pool[TEMPESTA.tier]?.includes(TEMPESTA.item);
  const free=tempestaFree(buy), once='It comes once: no case after the one that brings it can bring it again, so more than '+t.in+' '+casesWord+' never helps toward it.';
  const notes=[
    old?'Your next case was issued before the Tempesta joined the cases: it can\u2019t drop it at random, but it counts toward the guarantee.':'',
    casesNeedAccount()?'This build keeps cases on your account: sign in (free) to earn cases toward it.':'',
  ].filter(Boolean);
  const extra=[review?free:'',review?once:'',...notes].filter(Boolean);
  const label='Tempesta, Epic, rarity 3 of 4. Chance '+chance+'. Counter '+t.misses+' of '+by+'. Guaranteed by case '+by+'. '+most+' Never sold directly for money, gems or credits.';
  // The card (menus pass, 2026-12-21: "make the menus more aesthetic"): the figures stay on screen without a tap (chance,
  // counter pips, guaranteed-by case, most it can take with its real-money cost, the free route); only the explanations
  // sit in "How it works". The screen-reader sentence above still carries the whole disclosure.
  return <section className="ur-tempesta" data-tempesta={t.forced?'due':'open'} role="group" aria-label="Tempesta odds and guarantee">
    <p className="ur-sr" data-tempesta-sr>{[label,...extra].join(' ')}</p>
    <div aria-hidden="true" className="ur-t">
      <div className="ur-t-head">{!review&&<img src={tempestaPic} alt=""/>}<b>Tempesta</b><span className="ur-chip" data-rank="epic">Epic · tier 3 of 4</span></div>
      <p className="ur-t-chance"><span data-tempesta-chance><em>{figure}</em>{rest}</span></p>
      <div className="ur-t-meter">
        <span className="ur-pips">{Array.from({length:by},(_,i)=><i key={i} className={i<t.misses?'on':i===t.misses?'next':''}>{i===by-1?'★':''}</i>)}</span>
        <p data-tempesta-counter>Counter {t.misses} / {by} · guaranteed by case {by}</p>
      </div>
      <div className="ur-t-tiles">
        <div className="ur-stat ur-stat-wide" data-tempesta-most>
          <small>Most it can take</small>
          <b>{t.in} more {buy?'':'earned '}{casesWord}</b>
          {buy?<>
            <span className="ur-fig">{more?gems(cost):'$0.00'}</span>
            <span>{[s.cases.length?stock+' already in your stock':'',more?pack?'or one '+dollars(pack.product.cents)+' gem pack with your balance':'covered by your balance':'your unopened cases reach it'].filter(Boolean).join(' · ')}</span>
          </>:<span>Earned cases only for you · paid cases are US only, ages 13+</span>}
        </div>
        <div className="ur-stat"><small>Guaranteed by</small><b>Case {by}</b><span>One counter, bought and earned</span></div>
        <div className="ur-stat"><small>Free route</small><b>Earned cases</b><span>Weekly goals 3 and 6 each give one</span></div>
      </div>
      {notes.map((x,i)=><p key={i} className="ur-t-note" data-tempesta-note>{x}</p>)}
      <p className="ur-t-foot">Cases only · never sold directly for money, gems, Style Credits or cash.</p>
    </div>
    <details className="ur-how"><summary>How it works</summary>
      <p>{free}</p>
      <p>{once}</p>
      <p>Cases only: never sold directly for money, gems, Style Credits or cash. One counter for bought and earned cases; spending never changes the odds.</p>
    </details>
  </section>;
}
function Odds({s,review=false,buy=false}:{s:Ledger;review?:boolean;buy?:boolean}){
  const {rows,epicIn,ultraIn}=quote(s);
  const next=s.cases[0];
  // A case keeps the items it was issued with, so with an older one in stock the case being bought has its own table.
  const older=!!next&&(Object.keys(POOL) as (keyof typeof POOL)[]).some(t=>next.pool[t].join()!==POOL[t].join());
  const joined=newerItems(s).filter(i=>i!==TEMPESTA.item); // (the Tempesta's card has its own note)
  const table=(list:typeof rows)=>list.map(r=><div key={r.tier} data-rank={r.tier}><b><Rarity tier={r.tier}/><strong>{r.bp/100+'%'}</strong></b>
      <span>{r.bonus?r.bonus+' Style Credits':r.items.map((i,k)=><span key={i}>{k?' ':''}<i className={'ur-item'+(i===TEMPESTA.item?' ur-item-star':'')}>{item(i).name+' '}<em>{pct(r.bp/r.items.length)}</em></i></span>)}</span></div>);
  // One guarantee row: the counter as segments, "at most" as the right-hand figure with its gem and dollar cost, and the
  // pack line short underneath (same figures and wording as before the menus pass, 2026-12-21; no row is review-only now).
  const guarantee=(name:string,key:'epic'|'ultra',missed:number,n:number)=>{
    const pack=topUp(s,Math.max(0,n-s.cases.length)*ONE);
    return <div className="ur-g" data-guarantee={key} data-rank={key}>
      <div className="ur-g-left">
        <b>{name}</b>
        <span className="ur-seg" style={{gridTemplateColumns:'repeat('+GUARANTEE[key]+',minmax(0,1fr))'}}>{Array.from({length:GUARANTEE[key]},(_,i)=><i key={i} className={i<missed?'on':''}/>)}</span>
        <span className="ur-g-count">{missed}/{GUARANTEE[key]} misses</span>
      </div>
      <div className="ur-g-right"><span>At most</span><b>{n} more</b><span className="ur-fig">{gems(ONE*n)}</span></div>
      <p className="ur-g-note">{pack?'With your balance, one '+dollars(pack.product.cents)+' pack covers it':'Covered by your stock and balance'}</p>
    </div>;
  };
  return <section className="ur-odds">
    <small className="ur-label">Exact odds · next case</small>
    {table(rows)}
    {joined.length>0&&<p className="ur-fine" data-older-case>Your next case can{'\u2019'}t bring {joined.map(i=>item(i).name).join(', ').replace(/, ([^,]*)$/,joined.length>2?', or $1':' or $1')}: it was issued before {joined.length>1?'they':joined[0]===LUNA.item?'she':'it'} joined.</p>}
    {older&&<><small className="ur-label" data-new-case>Exact odds · a new case</small>
      <p className="ur-t-note">Your next case is an older one and keeps the items it came with. A new case holds the items below. These are its odds with no guarantee or Ultra boost due; your counters on the day you open it apply, and this screen shows its exact odds again before you do.</p>
      {table(quote({...s,cases:[],epicMisses:0,ultraMisses:0,tempestaMisses:0}).rows)}</>}
    {review&&<TempestaOdds s={s} buy={buy} review/>}
    <KeyOdds s={s} buy={buy}/>
    <aside className="ur-guarantees" aria-label="Guarantees">
      <small className="ur-label">Guarantees</small>
      {guarantee('Epic or better','epic',s.epicMisses,epicIn)}
      {guarantee('Ultra','ultra',s.ultraMisses,ultraIn)}
    </aside>
    {review?<>
    <ul className="ur-prices" aria-label="Case prices">
      <li><small>One case</small><b>{amount(ONE)} gems</b><span>≈{dollars(ONE)}</span></li>
      <li><small>Ten cases</small><b>{amount(CASE_PRICES[10])} gems</b><span>≈{dollars(CASE_PRICES[10])}</span></li>
      {next&&<li><small>Next in line</small>{next.source==='earned'?<b>Earned free</b>:next.source==='starter'?<b>In the $2.99 starter pack</b>:<><b>{amount(next.cost)} gems</b><span>≈{dollars(next.cost)}</span></>}</li>}
    </ul>
    <p className="ur-fine">{next?'Opening costs $0.00. ':''}{terms}</p>
    <details className="ur-how"><summary>How the guarantees work</summary>
      <p>Limits assume single cases and no stock. You have {s.cases.length}. Earned and bought cases share every counter. After 12 misses Ultra rises to 10%. An Ultra resets both. A completed tier gives Style Credits and counts at that tier.</p>
    </details></>:<p className="ur-fine">Review costs and odds before each purchase or open.</p>}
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
const packSizes=PRODUCTS.filter(p=>p.kind==='pack');
// Purchases show only where they can complete in test mode. The iPhone app sells through Apple, so it shows them only
// with the sandbox cloud wallet active (only sandbox builds have one: the server verifies Apple's sandbox receipts);
// otherwise a device could never reach StoreKit's sandbox sheet (review 2026-12-16). The public web preview never does.
const checkoutClosed=()=>IOS_APP?!authority():CONFIG.preview;
export function ProfileMedal(){
  const [,refresh]=useState(0);
  useEffect(()=>onUltra(()=>refresh(v=>v+1)),[]);
  const s=wallet(),id=s.equipped.award;
  const medal=ITEMS.find(i=>i.slot==='award'&&i.id===id&&s.owned.includes(i.id));
  return medal?<p className="ur-medal" data-pass-badge={id}><span aria-hidden="true" style={{color:medal.hex}}>◆</span> {medal.name} · California Nights</p>:null;
}
export function Rewards({game,back,signIn,initial}:{initial?:RewardRoute|null;game:Game;back:()=>void;signIn:()=>void}){
  const comingSoon=checkoutClosed();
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
  const eligible=(i:Item)=>available(i.id,ctx)&&!s.retired.includes(i.id);
  const canOpen=ctx.garage&&ctx.wardrobe&&!ctx.off?.includes('cases');
  const paid=review?.action.type==='payment'||review?.action.type==='cases'||review?.action.type==='buy'||review?.action.type==='bundle';
  const caseReview=review?.action.type==='cases'||review?.action.type==='open'||review?.product?.kind==='starter';
  const buyCases=!comingSoon&&allowedCases(ctx)&&!ctx.off?.includes('checkout');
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
    const target=matches.find(b=>b.offsetTop>=node.scrollTop);
    (target||node).focus({preventScroll:true});
  },[place,review,revealing]);
  function up(){
    if(busy)return;
    if(review)go(tab,focus);
    else if(focus)go(tab);
    else if(revealing)void act({type:'dismiss'});
    else back();
  }
  function preview(i:Item){
    rememberReward({tab,item:i.id,from:positions.current[tab]||0,scroll:top.current?.scrollTop||0,root:initial?.root});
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
      if(action.type==='payment'||action.type==='cases'||action.type==='bundle')setNote(comingSoon?'Saved to your collection.':'Test complete. See Wallet for the receipt.');
      if(action.type==='pin')setNote(action.item?'Milestones assigned.':'Project paused. Your discount is saved.');
      if(action.type==='open'||action.type==='dismiss')setFocus('');
    }catch(e){
      const msg=e instanceof Error?e.message:'Try again.';
      setNote(msg);setReview(null);
      if(authority())void reloadWallet();
    }finally{lock.current=false;setBusy(false);}
  }
  function tile(i:Item){
    return <button key={i.id} className="ur-tile" data-rank={i.tier} data-look={i.id} onClick={()=>go(tab,i.id)}>
      {!i.tier&&<i style={{backgroundColor:i.hex}}/>}<span>{i.tier&&<Rarity tier={i.tier}/>}<b>{i.name}</b><small>{i.tier?'':i.slot+' · '}{owned(i.id)?s.equipped[i.slot]===i.id?'Equipped':'Owned':i.caseOnly?'Cases only · guaranteed by case '+TEMPESTA.by:i.gems?gems(price(s,i.id)):i.credits+' Style Credits'}</small></span>
    </button>;
  }
  function product(p:Product){
    const done=p.kind==='club'?club:p.kind==='starter'?s.starter:p.kind==='pass'?pass.premium:false;
    const art=p.kind==='club'?<ClubCrest/>:p.kind==='starter'?<img src={closed} alt=""/>:null;
    if(comingSoon&&!done){
      if(!art)return <section key={p.id} className="ur-deal"><h3>{p.name}</h3><p>Coming soon</p></section>;
      return <section key={p.id} className="ur-deal ur-preview" data-kind={p.kind}>
        <span className="ur-product-art">{art}</span>
        <div><h3>{p.name}</h3><p>{p.kind==='starter'?'500 gems, a wrap and a case':'Monthly wrap and daily sign-in gems'}</p></div>
      </section>;
    }
    return <section key={p.id} className="ur-deal" data-kind={p.kind}>{art&&<span className="ur-product-art">{art}</span>}
      <h3>{p.name}</h3><p>{offer(p,s,ctx.now)}</p>
      {p.kind==='starter'&&<button onClick={()=>go(tab,'starter_wrap')}>See wrap</button>}
      {p.kind==='club'&&<button onClick={()=>go(tab,clubWrap(ctx.now))}>See wrap</button>}
      {done?<b>{club&&p.kind==='club'?'Active until '+pt(s.clubUntil):'Owned'}</b>:
        <button data-offer={p.id} className="ur-main" disabled={p.kind==='starter'&&!canOpen} onClick={()=>ask({type:'payment',product:p.id},p.name,0,p)}>Review · {dollars(p.cents)}{p.kind==='club'?'/month':''}</button>}
    </section>;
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
      {p?<p>Test only. No real charge. {terms}</p>:paid&&<p>{terms}</p>}
      {cost>0&&<p>Use {gems(cost)} · Balance {s.gems} → {Math.max(0,s.gems-cost)}</p>}
      {caseReview&&<Odds s={s} review buy={buyCases}/>}
      {caseReview&&paid&&<p>Paid cases require a US account, ages 13+; under 18 a parent or guardian must agree. Cases can also be earned without a purchase.</p>}
      {renew&&<section><p>Apple bills $4.99 at confirmation and monthly until cancelled. Renews automatically at the same price within 24 hours of the end of the term. Cancel at least 24 hours before renewal under Settings → Apple Account → Subscriptions. Access continues through the paid term. In this test, cancel in Wallet. No real renewal.</p>
        {links?.privacy&&<p><a href={links.terms}>Terms of use</a> <a href={links.privacy}>Privacy</a> <a href={links.manage}>Manage membership</a></p>}
        <label><input type="checkbox" checked={agreed} onChange={e=>agree(e.target.checked)}/> I agree to automatic renewal at $4.99 per month.</label></section>}
      {stale?<p>Wallet changed. Return and review the updated terms.</p>:
       requiresAge&&!authority()?<form onSubmit={e=>{
         e.preventDefault();const v=new FormData(e.currentTarget);
         try{recordAge(Number(v.get('year')),Number(v.get('month')),String(v.get('country')));setNote('');}
         catch(err){setNote(String(err));}
       }}>
        <p>When were you born? Only your age band and storefront region stay on this device.</p>
        <input name="month" type="number" placeholder="Month" aria-label="Month" required min="1" max="12"/>
        <input name="year" type="number" placeholder="Year" aria-label="Year" required min="1900" max={new Date().getFullYear()}/>
        <select required name="country" aria-label="Storefront region" defaultValue=""><option value="">Storefront region</option><option value="US">United States</option><option value="BE">Belgium</option><option value="other">Other region</option></select><button>Continue</button>
       </form>:
       invalid?<p>{adult?'Case purchases require a US account, ages 13 and over. You can still earn free cases.':'Purchases are for ages 13+. Test packs are limited to the US.'}</p>:
       p&&authority()&&(!applePrice||(renew&&!links?.privacy))?<p>Apple checkout is unavailable. No charge has been made.</p>:
       (p||adult)&&(comingSoon||(CONFIG.live&&!authority()))?<p>Checkout is closed in this build.</p>:
       (p||adult) && !ctx.signedIn?<><p>Sign in first. Your guest progress stays here when you switch accounts.</p><button onClick={signIn}>Store sign-in</button></>:
       short&&comingSoon?<p>Earn {cost-s.gems} more gems by playing.</p>:short?<><p>Short by {cost-s.gems} gems. The smallest sufficient pack is {short.product.name} for {dollars(short.product.cents)}{short.bonus?' plus '+short.bonus+' bonus gems':''}. You would have {short.leftover} left. You can keep playing for free.</p><button onClick={()=>go('Wallet')}>See packs</button></>:
       <>
        {paid&&ctx.age<18&&<label><input type="checkbox" checked={parent} onChange={e=>approve(e.target.checked)}/> My parent or guardian agrees to this purchase.</label>}
        <button data-confirm className="ur-main" disabled={busy||!!bank||!!(renew&&!agreed)||!!(paid&&ctx.age<18&&!parent)} onClick={()=>void act(r.action,r.rev)}>
          {busy?'Working…':r.action.type==='open'?'Open now · $0.00':paid?(comingSoon?'Use gems':'Confirm test purchase'):'Confirm'}
        </button>
       </>}
      <button onClick={()=>go(tab,focus)} disabled={busy}>Cancel</button>
    </>;
  }
  function detail(i:Item){
    if(i.caseOnly)return <>
      <div className="ur-kicker"><Rarity tier={i.tier}/><small>car</small></div><h2>{i.name}</h2>
      <p>{owned(i.id)||game.profile.p.vehicles.includes(TEMPESTA.car)?'In your garage. It’s yours for good.':'The fastest car you can earn: '+cardLine(game,TEMPESTA.car)+'. It comes only from After Hours Cases, at Epic, and every player gets it free by case '+TEMPESTA.by+'.'}</p>
      <TempestaOdds s={s} buy={buyCases} review/>
      <button onClick={()=>go('Cases')}>Cases</button>
      <button onClick={()=>go(tab)}>Back to {tab}</button>
    </>;
    if(i.slot==='character')return <>
      <div className="ur-kicker"><Rarity tier={i.tier}/><small>character</small></div><h2>{i.name}</h2>
      <img className="ur-face" src={lunaFace} alt=""/>
      <button onClick={()=>preview(i)}>See her in the Character menu</button>
      {owned(i.id)?<p>Yours for good. Choose her in the Character menu.</p>:<>
        <p data-luna-chance>From After Hours Cases, Epic, tier 3 of 4. {lunaChance()}. The Epic guarantee covers the tier, never her alone. Or get her directly.</p>
        <button className="ur-main" onClick={()=>ask({type:'buy',item:i.id},i.name,price(s,i.id))}>Get directly · {gems(price(s,i.id))}</button>
        <button disabled={s.styleCredits<i.credits} onClick={()=>ask({type:'redeem',item:i.id},i.name+' for '+i.credits+' Style Credits')}>Redeem · {i.credits} Style Credits</button>
        <button onClick={()=>go('Cases')}>Cases</button></>}
      <p className="ur-fine">Looks only: she drives the same as everyone.</p>
      <button onClick={()=>go(tab)}>Back to {tab}</button>
    </>;
    if(i.id===ROOFTOP_KEY.item)return <>
      <div className="ur-kicker"><Rarity tier={i.tier}/><small>place key</small></div><h2>{i.name}</h2>
      <KeyDetail s={s} cash={game.profile.p.credits} buy={buyCases} age={ctx.age} busy={busy||!!bank}
        onGems={()=>ask({type:'buy',item:i.id},i.name,price(s,i.id))}
        onCredits={()=>ask({type:'redeem',item:i.id},i.name+' for '+i.credits+' Style Credits')}
        onCash={()=>ask({type:'cash',item:i.id},i.name+' for '+ROOFTOP_KEY.cash.toLocaleString('en-US')+' cash')}/>
      <button onClick={()=>go(tab)}>Back to {tab}</button>
    </>;
    const have=owned(i.id),on=s.equipped[i.slot]===i.id,amount=price(s,i.id);
    const external=['outfit','arrival','body'].includes(i.slot)||i.id==='aurora_wrap';
    return <>
      <div className="ur-kicker">{i.tier?<Rarity tier={i.tier}/>:<small>{i.kind}</small>}<small>{i.slot}</small></div><h2>{i.name}</h2>
      {i.slot==='award'&&<div className="ur-medal" style={{backgroundColor:i.hex}}>OC</div>}
      {external?<button onClick={()=>preview(i)}>Preview {i.slot==='outfit'?'in Wardrobe':i.slot==='arrival'?'Crew Arrival':'in Garage'}</button>:
        <FinishPreview game={game} id={i.id}/>}
      {i.slot==='outfit'&&have?<p>Use Wardrobe to fit or remove individual pieces.</p>:i.id==='oc_vespera'&&!game.profile.p.vehicles.includes('rossini-corsa')?<p>The OC Vespera appearance needs the Tempesta: it comes from After Hours Cases, free by case {TEMPESTA.by} through play.</p>:have?<button className="ur-main"  disabled={busy} onClick={()=>void act({type:'equip',item:on?'':i.id,slot:i.slot})}>{on?'Remove':'Equip'}</button>:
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
  const next=count<3?3:count<5?5:count<6?6:10;
  const track=PASS.map(l=><div key={l.level} className="ur-level">
    <b>{pass.level>=l.level?'✓ ':''}{l.level}</b>{tile(l.free)}{tile(l.premium)}{l.gems>0&&<small>Premium · +100 gems</small>}</div>);
  function body(){
    if(review)return confirm(review);
    if(inspect)return detail(inspect);
    if(tab==='Tonight')return <>
      <div className="ur-hero">
        <img src={closed} alt=""/>
        <small>Weekly goals · {count}/10</small>
        <h2>{count>=6?'California Nights':count>=3&&count<5?'25 Ultra Gems':'After Hours'}</h2>
        <p>{count>=6?'Weekly cases earned. See Pass for your remaining levels.':(next-count)+' more '+(next-count===1?'goal':'goals')+(next===5?' to earn 25 gems.':' for a case and a style milestone.')}</p>
        <progress value={count} max={10}/>
      </div>
      <div className="ur-columns"><section>
        <small>Choose your next drive</small>
        <h3>Through {pt(cal.nextWeek-1)} PT</h3>
        {(expanded||!choices.length?goalList:choices.slice(0,3)).map(k=><div key={k} className={'ur-goal'+(goals.includes(k)?' done':'')}><b>{goals.includes(k)?'✓':'○'}</b>{GOALS[k]}</div>)}
        {!!choices.length&&<button aria-expanded={expanded} onClick={()=>setExpanded(!expanded)}>{expanded?'Show fewer':'All 10 goals'}</button>}
        <details><summary>How to earn gems</summary><p>Three active miles per week earn 15 gems. Finish all three daily challenges for 5. Your first active mile earns 100, mile 50 earns 50, and mile 100 earns 100.</p></details>
      </section><div>
        <section><small>This week</small><h3>Play your way</h3>
          <p>Goals 3 and 6 each give a case and a milestone. Goal 5 gives 25 gems. End a manual Free Drive after a full active mile with no crash or wrong-way driving.</p>
          <button className="ur-main" onClick={()=>go('Cases')}>Cases · {s.cases.length} ready</button>
        </section>
        <section><small>{s.milestones} banked milestones</small>
          <h3>{s.pinned?item(s.pinned).name:'Pin a style project'}</h3>
          <p>Each milestone removes 100 gems from the price. Play all the way to free.</p>
          <button onClick={()=>go('Projects',s.pinned)}>View projects</button>
        </section>
      </div></div>
    </>;
    if(tab==='Projects')return <>
      <small>Featured through {pt(cal.nextWeek-1)} PT</small><h2>In rotation</h2>
      <div className="ur-grid">{featured(ctx.now).filter(eligible).map(tile)}</div>
      <h3 className="ur-head">Style projects · {s.milestones} banked</h3>
      <p className="ur-fine">Pin one. Earn a milestone at 3 and 6 weekly goals, each worth 100 gems off. {terms}</p>
      <div className="ur-grid">{ITEMS.filter(i=>i.kind==='project'&&eligible(i)).map(tile)}</div>
      <h3 className="ur-head">Bundles</h3><div className="ur-grid">
        {BUNDLES.filter(b=>b.items.every(id=>eligible(item(id)))).map(b=>{
          const amount=bundlePrice(s,b.id);
          return <section key={b.id}><small>{b.discount}% off remaining items</small><h3>{b.name}</h3>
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
          <div className={r.item&&(isOutfit(r.item)||r.item===LUNA.item)?'ur-worn':undefined}><img src={opened} alt=""/><img src={closed} alt=""/>{r.item&&isOutfit(r.item)&&<FitStage id={driver} item={r.item}/>}{r.item===LUNA.item&&<FitStage id={LUNA.character}/>}</div>
          <h2>{r.item?item(r.item).name:r.bonus+' Style Credits'}</h2>
          <p>{r.item===TEMPESTA.item?'The Tempesta is in your garage now. It’s yours for good.':r.item===ROOFTOP_KEY.item?'The roof deck at The Schefller is open to you. Take the lift to R.':r.item===LUNA.item?'Luna is yours for good. Choose her in the Character menu.':r.item?'Saved to your collection.':'You completed this tier. Choose a reward in the archive.'}</p>
          <button className="ur-main" onClick={()=>void act({type:'dismiss'})}>Continue</button>
          {r.item&&<button onClick={async()=>{await act({type:'dismiss'});if(!wallet().reveal)go('Projects',r.item);}}>View reward</button>}
        </section>;
      }
      return <>
        <div className="ur-hero ur-case"><img src={closed} alt=""/><small>{collection} of {caseItems.length} collected</small>
          <h2>After Hours Case</h2><p className="ur-case-free">Earn cases free at 3 and 6 weekly goals.</p>
          <p className="ur-stock">{!comingSoon&&<span className="ur-case-price"><img src={diamond} alt=""/>{gems(CASE_PRICES[1])}</span>}<span className="ur-case-n">{s.cases.length} unopened</span><span>{s.styleCredits} Style Credits</span></p></div>
        {!canOpen&&<p>Cases stay sealed until both Wardrobe and Garage are available. Your progress is saved.</p>}
        <TempestaOdds s={s} buy={buyCases}/>
        <Odds s={s} buy={buyCases}/>
        <div className="ur-actions">
        <button className="ur-main" disabled={!canOpen||!s.cases.length} onClick={()=>ask({type:'open'},'Open one case')}>Review open · Free</button>
        {comingSoon?<p className="ur-fine">Earn a case at 3 and 6 weekly goals. Case purchases coming soon.</p>:<>
        {([1,10] as const).map(n=><button key={n} disabled={!canOpen||!!ctx.age&&!allowedCases(ctx)} onClick={()=>ask({type:'cases',count:n},n===1?'One case':'Ten cases',CASE_PRICES[n])}>{n===1?'1 case':'10 cases'} · {gems(CASE_PRICES[n])}</button>)}
        <p className="ur-fine">Paid cases · US, ages 13+ (under 18 with a parent's OK). Earn cases free at 3 and 6 weekly goals.</p>
        </>}
        </div>
        <h3 className="ur-head">Choose directly</h3><p className="ur-fine">Collect Aurora and Black Crown to unlock the OC Vespera look. The Epic and Ultra guarantees cover a tier, never a specific prize; the Tempesta has its own guarantee, by case {TEMPESTA.by}, and is the one case item not sold directly.</p>
        <div className="ur-grid">{caseItems.filter(eligible).map(tile)}</div>
        <h3 className="ur-head">Style archive</h3><div className="ur-grid">{ITEMS.filter(i=>i.kind==='archive').map(tile)}</div>
      </>;
    }
    if(tab==='Pass')return <>
      <section className="ur-passhead"><small>Ultra Pass · {pass.level}/30</small><h2>California Nights</h2>
      <progress value={pass.level} max={30}/>
      <p className="ur-fine">{30-pass.level} levels left. Each distinct weekly goal earns a level. Repeat a goal to catch up one missed week at a time, for pass progress only. Ten per week, 30 total. Both tracks advance together.</p></section>
      {seasonActive(ctx.now)?product(PRODUCTS.find(p=>p.kind==='pass')!):<p>Season closed. Earned items stay in your collection.</p>}
      <div className="ur-level"><b>LV</b><b>Free</b><b>Premium</b></div>{track}
    </>;
    return <>
      <div className="ur-wallet-hero">
        <NightDrive/>
        <WalletGem/>
        <small>{ctx.signedIn?'Account':'Guest'} {comingSoon?'wallet':'test wallet'}</small>
        <h2><b>{amount(s.gems)}</b> Ultra Gems</h2>
        <div className="ur-credit"><img src={coin} alt=""/>{amount(s.styleCredits)} Style Credits</div>
      </div>
      <button className="ur-earn" onClick={()=>go('Tonight')}>
        <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round">
          <path d="M4 22V3c5-4 11 4 16 0v11c-5 4-11-4-16 0"/>
          <path fill="currentColor" stroke="none" d="M4 3h5v5H4zm5 5 5 1v5l-5-1zm5-3 6-1v5l-6 1z"/>
        </svg>
        <span>Weekly goals</span><span>{count} / {goalList.length}</span><span aria-hidden="true">›</span>
      </button>
      {!comingSoon&&<p className="ur-terms">{terms} Your guest and account wallets are separate. {!ctx.signedIn&&'Sign in at the Store before testing a pack.'}</p>}
      <div className="ur-shop-title"><h3>Wallet extras</h3><span>{comingSoon?'Coming soon':'Test mode'}</span></div>
      <div className="ur-grid ur-specials">{PRODUCTS.filter(p=>p.kind==='club'||p.kind==='starter').map(product)}</div>
      {club&&(authority()?<a href="https://apps.apple.com/account/subscriptions">Manage with Apple</a>:s.clubRenew?<button onClick={()=>ask({type:'cancelClub'},'Cancel test renewal? Your wraps stay.')}>Cancel test renewal</button>:<p>Renewal cancelled</p>)}
      {comingSoon?<details className="ur-sizes">
        <summary><img src={packs} alt=""/><span>Gem packs<span>{amount(packSizes[0].gems)} to {amount(packSizes[packSizes.length-1].gems)} Ultra Gems</span></span></summary>
        <ul>{packSizes.map(p=><li key={p.id}><img src={diamond} alt=""/>{amount(p.gems)}</li>)}</ul>
      </details>:<>
        <h3 className="ur-head"><img src={packs} alt=""/> Gem packs · US test prices</h3>
        <div className="ur-grid">{packSizes.map(product)}</div>
      </>}
      {comingSoon&&<p className="ur-terms">{terms} Your guest and account wallets are separate.</p>}
      <details className="ur-history" ref={historyPanel}><summary>Transaction history · {s.history.length}</summary>
      {!s.history.length&&<p>No transactions yet.</p>}
      {s.history.slice().reverse().map(h=><section key={h.id}><small>{pt(h.at)} PT · {dollars(h.cents)}</small>
        <b>{h.label}</b><p>{h.gems} gems · {h.credits} Style Credits {h.grants.map(id=>ITEMS.find(i=>i.id===id)?.name).join(' · ')}</p></section>)}</details>
    </>;
  }
  return <div className="overlay center ur-layer">
    <div className="ur" role="dialog" aria-label="Rewards" aria-modal="true">
      <header>{(!initial?.root||review||focus||revealing)&&<button data-ultra-back onClick={up} disabled={busy}>‹ {review?'Back':focus||revealing?tab:'Store'}</button>}<strong>Rewards</strong>
        {(!inWallet||!comingSoon)&&<small className="ur-mode">OC Ultra   /   {comingSoon?'Play to earn':'Test mode   ·   No charges'}</small>}
        {inWallet?<button className="ur-receipt" onClick={showHistory} aria-label="Transaction history">
          <svg width="21" height="21" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
            <path d="M3 11a9 9 0 1 1 2.5 7M3 5v6h6M12 7v5l3.5 2"/>
          </svg>History</button>:<button className="ur-balance" onClick={()=>go('Wallet')} aria-label={s.gems+' gems, '+s.styleCredits+' Style Credits'}>
          <img src={diamond} alt=""/>{s.gems}<img src={coin} alt=""/>{s.styleCredits}</button>}</header>
      <nav aria-label="Reward sections" onKeyDown={e=>{
        if(!['ArrowRight','ArrowLeft','Home','End'].includes(e.key))return;
        e.preventDefault();
        const next=e.key==='Home'?0:e.key==='End'?tabs.length-1:(tabs.indexOf(tab)+(e.key==='ArrowRight'?1:-1)+tabs.length)%tabs.length;
        const n=e.currentTarget;
        go(tabs[next]);requestAnimationFrame(()=>n.querySelectorAll('button')[next]?.focus({preventScroll:true}));
      }}>{tabs.map(t=><button key={t} aria-current={t===tab?'page':undefined} onClick={()=>go(t)}>{t}</button>)}</nav>
      <div className="ur-scroll" ref={top} tabIndex={-1}>
        {(bank||note)&&<p role="status">{bank||note} {bank&&<button onClick={()=>void reloadWallet()}>Retry</button>}</p>}
        {body()}
      </div>
    </div>
  </div>;
}
