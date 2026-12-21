import {item} from '../../ultra/rules';
import {CARDS, collections, milePrints, SETS} from './config';

// One copy is sufficient for every frame. The ledger owns whole print sets.
export function cardBook(miles:number, owned:readonly string[]) {
  const cards=CARDS.map(c=>{
    const at=milePrints.get(c.id);
    if(at!==undefined)return {...c,miles:at,owned:miles>=at,requirement:at?'Drive '+at+' active miles':'Welcome print'};
    const set=item(SETS[c.r]);
    return {...c,miles:undefined,owned:owned.includes(set.id),requirement:set.name+' · '+set.gems+' gems or '+set.credits+' Style Credits'};
  });
  const collectionDone = (col:string) => cards.every(c=>c.col!==col || c.owned);
  return {cards,level:1+collections.filter(c=>collectionDone(c.id)).length};
}
