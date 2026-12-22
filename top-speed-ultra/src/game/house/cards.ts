import {CARDS, legacyPrints, milePrints} from './config';

export function cardBook(miles:number, owned:readonly string[], hung:ReadonlySet<string> = new Set()) {
  const cards=CARDS.map(c=>{
    const at=milePrints.get(c.id)!;
    const set=legacyPrints.get(c.id);
    const unlocked=miles>=at || (set!==undefined && owned.includes(set));
    return {...c,miles:at,owned:unlocked,hung:unlocked && hung.has(c.id),
      requirement:at?'Drive '+at+' active miles':'Welcome print'};
  });
  // The welcome print is level one. Moving, removing or re-hanging the
  // same print neither farms extra levels nor takes one away.
  const collected=cards.filter(c=>c.owned).length;
  const displayed=cards.filter(c=>c.hung).length;
  return {cards,level:collected+displayed,displayed};
}
