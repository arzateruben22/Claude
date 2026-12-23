// What a player reads when online says no, or ends. Solo play is never touched by any of these.
const WORDS:Record<string,string>={
  'online-full':'Online is full right now. Try again in a few minutes.',
  full:'That room is full. A room holds eight.',
  code:'That invite does not work. Ask your friend for a new one.',
  joined:'You are already driving online on another device.',
  elsewhere:'You joined a room on another device.',
  rate:'Too many tries. Wait a minute, then try again.',
  signin:'Sign in to drive online.',
  policy:'Online is not open for this account.',
  banned:'This account cannot join online rooms.',
  disabled:'Online is closed right now.',
  removed:'The host removed you from the room.',
  idle:'You were parked for a while, so you are back in solo.',
  solo:'Nobody else was in the room, so it closed. You are back in solo.',
};
export const FULL=WORDS['online-full'];
export const words=(reason:string)=>Object.prototype.hasOwnProperty.call(WORDS,reason)?WORDS[reason]:'Could not reach the online room. You can keep driving solo.';
export const TUNE_WORDS={
  race:'Every car runs its race tune here, so nobody bought a faster one.',
  unleashed:'Unleashed cars are allowed in this room. They are faster than the rest.',
};
