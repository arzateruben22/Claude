// Paying in-game cash for the Rooftop Key. The cash is in the player's save and the key is in the wallet, so the order is:
// check the balance, leave a note of what will be owed (game/owed.ts), get the key granted, then the save pays the note.
// A refused or failed grant takes nothing; an owned key is refused by the ledger (rules.ts), so nobody can pay twice; a
// second tap while the first is on its way is ignored. A page closed midway pays at its next load, and another tab's older
// copy of the save pays before it is written.
import {note} from '../game/owed';
/** `settle` saves the player's profile, which pays every note the wallet has honoured */
export type Purse={cash():number;settle():void};
let busy=false;
export async function payForKey(price:number,purse:Purse,id:string,grant:(id:string)=>Promise<void>):Promise<void>{
  if(busy)throw new Error('Already buying the key.');
  if(!(purse.cash()>=price))throw new Error('Not enough cash. Drive to earn more.');
  busy=true;
  try{note(id,price);await grant(id);purse.settle();}
  finally{busy=false;}
}
