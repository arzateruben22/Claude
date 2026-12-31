// Explicit owner preview. Never wait for the replacement in a menu and never
// change a character already on screen while the player is interacting.
import {resolve} from '../../ultra/wardrobe/outfits';
import {preflight} from './maps';
import type {PersonOptions} from '../people/params';
import type {Person} from '../people/person';
type Tier='ultra'|'retro';
const state=globalThis as typeof globalThis & {
  __realChad?:Tier;__chadState?:'loading'|'ready'|'failed';__chadShown?:number;
  __chadLowMemory?:boolean;__chadCard?:string;
};
let factory:((opts:PersonOptions,near:Tier)=>Person)|undefined;
const tier=state.__realChad;
const low=()=>state.__chadLowMemory||((typeof navigator!=='undefined'&&(navigator as Navigator & {deviceMemory?:number}).deviceMemory)||8)<3;
if(tier==='ultra'||tier==='retro'){
  state.__chadState='loading';
  let done=false;
  const fail=()=>{done=true;state.__chadState='failed'};
  if(low())fail();
  else{
    const timer=setTimeout(fail,8000);
    // Start the four required Ultra maps (two in Retro) in parallel
    // with the optional actor chunk. Lower detail needs the lite pair.
    // Neither resource can activate a partial or late character.
    void Promise.all([preflight(tier==='ultra'),import('./actor')]).then(([cacheMaps,api])=>{
      if(done||low())return fail();
      cacheMaps();
      factory=api.realDriver;state.__chadState='ready';done=true;
      // Keep the original portrait on screen until this optional still is
      // valid. A missing still must never take down a working 3D model.
      if(typeof document!=='undefined'){
        const card=new Image();
        card.onload=()=>{
          if(card.naturalWidth===320&&card.naturalHeight===400)state.__chadCard=card.src;
        };
        card.src='./od-chad/card.webp';
      }
    }).catch(fail).finally(()=>clearTimeout(timer));
  }
}
export function previewChad(o:PersonOptions) {
  if(!factory||!tier||!state.__realChad||low()||/:(crowd|staff)$/.test(o.name??''))return null;
  // A display-only fit can be viewed by anyone in the wardrobe. A worn
  // selection still has to pass the game's ownership and rig checks.
  if(o.wardrobePreview||Object.keys(o.wardrobe?.slots??{}).length){
    if(!o.wardrobe||!resolve('chad',o.wardrobe,!!o.wardrobePreview))return null;
  }
  try{
    const model=factory(o,tier);
    state.__chadShown=(state.__chadShown??0)+1;
    return model;
  }catch{factory=undefined;state.__chadState='failed';return null}
}
