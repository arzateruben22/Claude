// One-shot navigation only. No history on disk or changes to the game save.
export const rewardTabs=['Tonight','Projects','Cases','Pass','Wallet'] as const;
export type RewardTab=typeof rewardTabs[number];
export type RewardRoute={tab:RewardTab;item:string;scroll:number;from:number;root?:boolean;to?:string};
// root: opened as the menu's own Rewards tab, so there is no page to go back to; to: the page that opened it here, by name, which Back goes straight to
let pending:RewardRoute|null=null, ready=false;
export function rememberReward(route:RewardRoute){
  pending=route;ready=false;
}
export function returnToRewards():boolean{
  ready=!!pending;
  return ready;
}
// The player left the preview another way (a dock link, another panel): no later close returns to Rewards.
export function forgetReward(){
  pending=null;ready=false;
}
export function takeRewardRoute():RewardRoute|null{
  const route=ready?pending:null;
  ready=false;pending=null;
  return route;
}
// The Rewards tab (src/ui/menu/Shell.tsx): the next Store that opens shows Rewards.
export function openRewards(){
  pending={tab:'Tonight',item:'',scroll:0,from:0,root:true};ready=true;
}
