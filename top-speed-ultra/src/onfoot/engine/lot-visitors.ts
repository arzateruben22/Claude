// The city clock stays paused, so only this lot's pedestrians advance.
import { finish } from './slices';
import type * as THREE from 'three';
import { visitor, type LotArrival } from '../../game/anaheim/VenueLots';
import { seededGuest, guestOf } from '../guests/guest';
import { buildPerson } from '../people';

export function lotVisitors(a: LotArrival, [ox, oz]: readonly [number, number], scene: THREE.Scene, venue: 'bar' | 'lot' = 'lot') { return finish(lotVisitorsSteps(a, [ox, oz], scene, venue)); }
/** the same, one of them at a time (slices.ts) */
export function* lotVisitorsSteps(a: LotArrival, [ox, oz]: readonly [number, number], scene: THREE.Scene, venue: 'bar' | 'lot' = 'lot') {
  const time = () => a.time + a.elapsed;
  const guest = (i: number) => {
    const v = visitor(a.site, i, time());
    // (2026-12-21: their own person, in the skin and the shirt they were seen in from the car)
    const options = seededGuest(3211 + i * 71, venue, {skin: v.skin, top: v.shirt}), who = guestOf(options)!;
    const body = buildPerson({...options, quality: 'phone', lod: 2});
    body.group.name = v.id;
    body.group.traverse(m => { m.castShadow = false; });
    scene.add(body.group);
    return {body, skin: who.skin, shirt: who.top.color};
  };
  const people: ReturnType<typeof guest>[] = [];
  for (let i = 0; i < a.count; i++) { yield; people.push(guest(i)); }
  yield;
  let greeting = 2.5;
  const advance = (dt: number, player?: {x: number; z: number}, greet?: () => void) => {
    a.elapsed += dt; greeting -= dt;
    for (let i = 0; i < people.length; i++) {
      const {body} = people[i], v = visitor(a.site, i, time());
      body.group.position.set(v.x - ox, v.ground, v.z - oz);
      body.group.rotation.y = v.h;
      body.play(v.walking ? 'walk' : i >= 2 ? 'talk' : 'idle');
      body.update(dt);
      const p = body.group.position;
      if (player && greet && greeting <= 0 && greeting > -14 && Math.hypot(player.x - p.x, player.z - p.z) < 8) {
        greet(); greeting = -15;
      }
    }
  };
  advance(0);
  return {
    advance,
    /** you have parked: the people who are in the lot now (built while you were still driving here) */
    at(now: LotArrival) {
      a = now;
      while (people.length > a.count) { const {body} = people.pop()!; scene.remove(body.group); body.dispose(); }
      while (people.length < a.count) people.push(guest(people.length));
      advance(0);
    },
    /** how far a point is from the nearest one's body (the camera's near plane keeps clear of them) */
    clearance(x: number, z: number) { let d = Infinity; for (const {body: {group: {position: p}}} of people) d = Math.min(d, Math.hypot(p.x - x, p.z - z) - 0.4); return d; },
    /** where they are (page coordinates), written after `out`'s first `k` entries: returns the new count */
    soft(out: { x: number; z: number; r: number }[], k: number) {
      for (const {body} of people) {
        const o = out[k] ?? (out[k] = {x: 0, z: 0, r: 0.26}), p = body.group.position;
        o.x = p.x; o.z = p.z; o.r = 0.26; k++;
      }
      return k;
    },
    dispose() { for (const {body} of people) { scene.remove(body.group); body.dispose(); } },
    report() {
      return {time: time(), people: people.map(({body: {group: g}, shirt, skin}) =>
        ({id: g.name, x: g.position.x + ox, z: g.position.z + oz, h: g.rotation.y, shirt, skin}))};
    },
  };
}
