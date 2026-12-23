import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { Game } from '../game/Game';
import { carById } from '../game/cars';
import type { CarId } from '../preview/car';
import { onUltra, ownsUltra, ultraSlot } from './bridge';
import { AURORA, bodyRow, canStudy, triedBody, isAppearance, type Design, type View } from './atelier';
import { DONOR, VESPERA } from './vespera';
import { reduced } from './pearl';
import { Rarity } from './Rarity';
import './atelier.css';

export function Atelier({game,initial,back,fromPreview}:{game:Game;initial:Design;back:()=>void;fromPreview:boolean}){
  const [design,pick]=useState(initial), [view,change]=useState<View>('front');
  const [message,note]=useState(''),[play,setPlay]=useState(0),[moving,setMoving]=useState(false);
  const [,refresh]=useState(0),cv=useRef<HTMLCanvasElement>(null);
  const customer=isAppearance(design), vespera=design===VESPERA;
  const slot=vespera?'body':'paint', current=ultraSlot(slot), active=current===design;
  const row=bodyRow(design), car=(row?.donor??game.carId) as CarId;
  const eligible=customer && ownsUltra(design) && (!vespera || game.profile.p.vehicles.includes(DONOR));
  const owner=canStudy(game.ownerMode);
  const studies:[Design,string][]=[[AURORA,'Aurora'],[VESPERA,'OC Vespera']];
  if(typeof __PRIVATE_GARAGE__ !== 'undefined' && __PRIVATE_GARAGE__ && owner)studies.push(['oc_monarch','OC Monarch'],['oc_halo','OC Halo']);
  const title=studies.find(([id])=>design===id)?.[1]||'Preview unavailable';
  useEffect(()=>onUltra(()=>refresh(n=>n+1)),[]);
  useLayoutEffect(()=>{
    const canvas=cv.current;
    if(!canvas||(!customer&&!owner))return;
    const size=Math.min(1096,Math.round(canvas.clientWidth*Math.min(devicePixelRatio,2)));
    canvas.width=size;canvas.height=Math.round(size*9/16);
    game.seedStage(canvas);
    game.openStudy(canvas,car,design,view);
    return ()=>game.closeReveal();
  },[car,game,design,view,customer,owner,play]);
  // "Skip animation" shows only while a camera move plays (owner, 2026-12-21: "What's the skip button for ?"): a light
  // check four times a second, which stops once the move has ended; never under reduced motion (nothing moves then)
  useEffect(()=>{
    if(reduced()||(!customer&&!owner)){setMoving(false);return;}
    const read=()=>{const on=game.studyPlaying;setMoving(on);return on;};
    read();
    const id=setInterval(()=>{if(!read())clearInterval(id);},250);
    return ()=>clearInterval(id);
  },[car,game,design,view,customer,owner,play]);
  const apply=()=>{
    if(!eligible&&!active)return;
    const complete=(ok:boolean)=>note(ok?(active?'Removed. Your previous paint is visible again.':'Equipped for Free Drive.'):'Your collection changed. Please try again.');
    window.dispatchEvent(new CustomEvent('ocu:equip',{detail:{slot,item:active?'':design,expected:current,complete}}));
  };
  const actor=(v:View,label:string)=><button type="button" aria-pressed={view===v} onClick={()=>{change(v);setPlay(n=>n+1);}}>{label}</button>;
  return <section className="oc-studio" aria-label="Ultra collection">
    <div className="oc-studio-bar"><button type="button" onClick={back}>‹ {fromPreview?'Back':'Paint & Wheels'}</button>
      <span>{customer?'Ultra collection':'Owner preview'}</span></div>
    <div className="oc-studio-grid">
      <div>
        <div className="oc-stage">
          <canvas ref={cv} role="img" aria-label={title+' · '+view} />
          {moving&&<button type="button" className="oc-skip" onClick={()=>{game.skipStudy();setMoving(false);}}>Skip animation <i aria-hidden="true">»</i></button>}
        </div>
        <div className="oc-studio-row oc-views" role="group" aria-label="View">
          {actor('front','Front')}{actor('rear','Rear')}
          {row&&actor('doors',vespera?'Butterfly doors':'Open doors')}
          {!customer&&!reduced()&&actor('roller','Rolling road')}
        </div>
      </div>
      <div className="oc-studio-info">
        <div className="oc-studio-row oc-designs" role="group" aria-label="Look">{studies.map(([id,name])=>
          <button key={id} data-design={id} aria-pressed={design===id} type="button" onClick={()=>{pick(id);change('front');note('');}}>{name}</button>)}</div>
        <div className="oc-studio-title"><h3>{title}</h3>{design===AURORA&&<Rarity id={design}/>}</div>
        {vespera?<><p>Black cherry, champagne turbines and an ivory cabin. Collect Aurora and Black Crown to unlock this style for the {carById(DONOR).name}.</p>
          <ul>{([[AURORA,'Aurora'],['aurora_shift_set','Black Crown']] as const).map(([id,name])=>
            <li key={id}><Rarity id={id}/> <b>{name}</b> <span data-owned={ownsUltra(id)}>{ownsUltra(id)?'Collected':'To collect'}</span></li>)}</ul>
          {!game.profile.p.vehicles.includes(DONOR)&&<p>Earn the {carById(DONOR).name} by driving. You can keep this look until then.</p>}
          </>:customer?<><p>Mint, ice and lilac pearl across the painted panels. Shown on your {carById(car).name}. Remove the wrap to reveal the original finish.</p>
            {ultraSlot('body')===VESPERA&&car===DONOR&&<p>The OC Vespera body covers this wrap until removed.</p>}</>:
          typeof __PRIVATE_GARAGE__ !== 'undefined' && __PRIVATE_GARAGE__ && <p>{design==='oc_monarch'?'Obsidian SUV · champagne roofline and four warm lift pads.':'Liquid silver coupe · glass canopy, four ice-blue lift rings and an ultra simple cockpit.'} A private styling study.{row?'':' The body alone lifts 16 cm on the stand.'} No inventory or vehicle changes.</p>}
        {typeof __PRIVATE_GARAGE__ !== 'undefined' && __PRIVATE_GARAGE__ && owner && row && !customer &&
          <button type="button" className="oc-studio-apply" onClick={()=>note(game.tryBody(triedBody()===design?'':design)===design?'On your '+carById(row.donor).name+' in this test build.':'Taken off.')}>{triedBody()===design?'Take it off':'Try it on the '+carById(row.donor).name}</button>}
        {customer&&(eligible||active)&&<button type="button" className="oc-studio-apply" onClick={apply}>{active?'Remove':'Equip'}</button>}
        {customer&&<p className="oc-studio-state" data-owned={active||ownsUltra(design)}>{active?'Equipped':ownsUltra(design)?'In your collection':'Preview'} · Cosmetics only</p>}
        <p role="status">{message}</p>
      </div>
    </div>
  </section>;
}
