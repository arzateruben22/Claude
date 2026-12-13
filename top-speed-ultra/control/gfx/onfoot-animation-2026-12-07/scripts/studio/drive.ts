// How the venues drive a body, copied line for line from the pages at the commit this folder is built from (the
// studio can't import them: they are inline in each page's main). AFTER the pass (no cadence scaling; the floor hook); the start build's copy is in git at c7e6a06f:
//   avatar():  lot57 main.ts and sportsbar/main.ts updateAvatar
//   npcStep(): sportsbar/crowd.ts stepNpc (walking) and arrived/placeAt (the seat)
//   npcDraw(): sportsbar/crowd.ts drawBodies
import type { Person } from '../../../../../src/onfoot/people';
import type { ClipLayer } from '../../../../../src/onfoot/engine/sim/clips';

interface Seat { stepOver?: boolean; booth?: import('../../../../../src/onfoot/people/booth').Booth; id: number; x: number; z: number; y: number; face: number; kind: string; at: string; ax: number; az: number }
interface P { previousStep: import('../../../../../src/onfoot/lot57/player').Player['previousStep']; x: number; y: number; z: number; heading: number; speed: number; seat: Seat | null }
export interface Npc { x: number; y: number; z: number; heading: number; path: [number, number][] | null; pi: number; speedK: number; seat: Seat | null; goalSeat: Seat | null; talk: boolean }
const WALK = 1.25;

export function reset() { /* nothing kept between figures */ }

export function avatar(p: Person, player: P, dt: number) {
  p.group.position.set(player.x, player.seat ? Math.max(-0.1, player.seat.y - 0.47) : player.y, player.z);
  p.group.rotation.y = player.heading;
  const sp = player.speed;
  p.play(player.seat ? 'sit' : sp > 0.15 ? 'walk' : 'idle');
  p.group.userData.previousStep = player.previousStep;
  p.group.userData.seatKind = player.seat?.stepOver ? 'stepOver' : player.seat?.kind;
  p.group.userData.booth = player.seat?.booth;
  p.group.userData.floor = 0;
  p.update(dt);
}

export function npcSeat(n: Npc, seat: Seat) { n.x = seat.x; n.z = seat.z; n.y = Math.max(-0.1, seat.y - 0.47); n.heading = seat.face; n.path = null; n.seat = seat; n.goalSeat = null; }
export function npcStand(n: Npc) { const s = n.seat!; n.seat = null; n.x = s.ax; n.z = s.az; n.y = 0; }

export function npcStep(n: Npc, dS: number) {
  const speed = WALK * n.speedK;
  if (n.path) {
    let left = speed * dS;
    while (left > 0 && n.path) {
      const tg = n.path[n.pi], dx = tg[0] - n.x, dz = tg[1] - n.z, d = Math.hypot(dx, dz);
      if (d <= left) { n.x = tg[0]; n.z = tg[1]; left -= d; n.pi++; if (n.pi >= n.path.length) { n.path = null; if (n.goalSeat) npcSeat(n, n.goalSeat); } }
      else { n.x += (dx / d) * left; n.z += (dz / d) * left; n.heading = Math.atan2(dx, dz); left = 0; }
    }
    if (n.path) n.y = 0;
  }
}

export function npcDraw(p: Person, n: Npc, dt: number, clips: ClipLayer) {
  p.group.position.set(n.x, n.y, n.z); p.group.rotation.y = n.heading;
  p.play(n.path ? 'walk' : n.seat ? 'sit' : n.talk ? 'talk' : 'idle');
  p.group.userData.floor = 0;
  p.group.userData.seatKind = n.seat?.stepOver ? 'stepOver' : n.seat?.kind;
  p.group.userData.booth = n.seat?.booth;
  p.update(dt); clips.apply(p, dt);
}
