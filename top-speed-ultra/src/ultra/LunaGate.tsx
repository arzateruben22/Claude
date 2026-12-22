// The ways to get Luna, on her card in the character menu (owner, 2026-12-22). Every figure comes from the rules: her
// exact chance on the next case from the same table the draw uses, her direct price like any Epic's. Nothing is bought
// here: the button opens her page in Rewards, where each purchase and open shows the full odds and guarantees first.
import {chance,item,LUNA,price,quote} from './rules';
import {wallet} from './wallet';
export const pct=(bp:number)=>(Math.round(bp)/100).toLocaleString('en-US',{maximumFractionDigits:2})+'%';
// Why she is, or isn't, in the next case. Empty when owned.
export function lunaChance():string {
  const s=wallet();
  if(s.owned.includes(LUNA.item))return '';
  const bp=chance(s,LUNA.item);
  if(bp)return pct(bp)+' on your next case';
  return quote(s).tempesta.forced?'Not in your next case: it is the guaranteed Tempesta':'Not in your next case: it was issued before she joined';
}
export function LunaGate({onRewards}:{onRewards?:(item:string)=>void}){
  if(!LUNA.on)return null;
  const s=wallet(),def=item(LUNA.item);
  if(s.owned.includes(LUNA.item))return <div className="luna-gate" data-luna="owned"><p>Yours for good. Looks only: she drives the same as everyone.</p></div>;
  return <div className="luna-gate" data-luna="locked">
    <p><b>After Hours Cases</b> Epic, tier 3 of 4. {lunaChance()}.</p>
    <p><b>Or directly</b> {price(s,LUNA.item)} gems, or {def.credits} Style Credits.</p>
    <p>Looks only: she drives the same as everyone.</p>
    {onRewards&&<button type="button" className="btn" id="luna-ways" onClick={()=>onRewards(LUNA.item)}>Ways to get her</button>}
  </div>;
}
