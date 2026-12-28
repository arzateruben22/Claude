// The ways to get Luna, on her card in the character menu (owner, 2026-12-22). Every figure comes from the rules: her
// exact chance on the next case from the same table the draw uses, her direct price like any Epic's. Nothing is bought
// here: the button opens her page in Rewards, where each purchase and open shows the full odds first, with no guarantee (2026-12-23).
import {lentUltra} from './bridge';
import {chance,chanceNew,item,LUNA,price} from './rules';
import {wallet} from './wallet';
export const pct=(bp:number)=>(Math.round(bp)/100).toLocaleString('en-US',{maximumFractionDigits:2})+'%';
// Why an Epic that joined later (Luna, the OC Halo) is, or isn't, in the next case. Empty when owned.
export const lunaChance=()=>epicChance(LUNA.item,'she','her');
export function epicChance(id:string,who='it',whom='it'):string {
  const s=wallet();
  if(s.owned.includes(id))return '';
  // A case keeps the items and odds it was issued with, so while an older one is next a case you get now can differ: both are said.
  const bp=chance(s,id),now=chanceNew(s,id),next=s.cases[0];
  const here=bp?pct(bp)+' on your next case':next?.pool[item(id).tier!].includes(id)?'Not in your next case: the old rules it came with leave no room for '+whom:'Not in your next case: it was issued before '+(who==='it'?'this car':who)+' joined';
  return here+(bp===now?', no guarantee':'. A case you get now: '+pct(now)+', no guarantee');
}
export function LunaGate({onRewards}:{onRewards?:(item:string)=>void}){
  if(!LUNA.on)return null;
  const s=wallet(),def=item(LUNA.item);
  if(lentUltra(LUNA.item)&&!s.owned.includes(LUNA.item))return <div className="luna-gate" data-luna="lent"><p>Open in your own copy (owner mode). Players get her from After Hours Cases or directly.</p></div>;
  if(s.owned.includes(LUNA.item))return <div className="luna-gate" data-luna="owned"><p>Yours for good. Looks only: she drives the same as everyone.</p></div>;
  return <div className="luna-gate" data-luna="locked">
    <p><b>After Hours Cases</b> Epic, tier 3 of 4. {lunaChance()}.</p>
    <p><b>Or directly</b> {price(s,LUNA.item)} gems, or {def.credits} Style Credits.</p>
    <p>Looks only: she drives the same as everyone.</p>
    {onRewards&&<button type="button" className="btn" id="luna-ways" onClick={()=>onRewards(LUNA.item)}>Ways to get her</button>}
  </div>;
}
