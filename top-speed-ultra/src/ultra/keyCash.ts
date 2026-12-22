// Paying in-game cash for the Rooftop Key. The cash is in the player's save and the key is in the wallet, so the order is:
// check the balance, get the key granted, then take the cash. A refused or failed grant takes nothing; an owned key is
// refused by the ledger (rules.ts), so nobody can pay twice; a second tap while the first is on its way is ignored.
export type Purse={cash():number;take(amount:number):void};
let busy=false;
export async function payForKey(price:number,purse:Purse,grant:()=>Promise<void>):Promise<void>{
  if(busy)throw new Error('Already buying the key.');
  if(!(purse.cash()>=price))throw new Error('Not enough cash. Drive to earn more.');
  busy=true;
  try{await grant();purse.take(price);}
  finally{busy=false;}
}
