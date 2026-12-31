// Read the current venue's existing sixteenth-note scheduler. The player
// may mute the game or suspend the phone. Dance motion never waits on audio.
export interface VenueBeat { readonly beat: number; readonly bpm:number }
let live:VenueBeat|null=null;
export function startBeat(track:VenueBeat){live=track}
export function stopBeat(track:VenueBeat){if(live===track)live=null}
export const songTempo=()=>live?live.bpm/60:2;
export const musicBeat=()=>live?.beat??NaN;
export function advanceBeat(phase:number,dt:number,tempo:number,beat=musicBeat()) {
  if(!Number.isFinite(beat))return phase+dt*tempo;
  if(!Number.isFinite(phase))return beat;
  // Lock smoothly to a nearby beat after an audio restart. Jumping
  // to the sequencer's absolute time would snap both knees at once.
  const next=phase+dt*tempo,delta=beat-next;
  const error=delta-Math.round(delta);
  return next+error*(1-Math.exp(-dt*5));
}
