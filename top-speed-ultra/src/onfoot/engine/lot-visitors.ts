// The city clock stays paused, so only this lot's pedestrians advance.
import type * as THREE from 'three';
import { visitor, type LotArrival } from '../../game/anaheim/VenueLots';
import { crowdPerson } from '../cast';
import { buildPerson } from '../people';

export function lotVisitors(a: LotArrival, [ox, oz]: readonly [number, number], scene: THREE.Scene) {
  const time = () => a.time + a.elapsed;
  const people = Array.from({length: a.count}, (_, i) => {
    const v = visitor(a.site, i, time());
    const options = crowdPerson(3211 + i * 71, 3 + i);
    const look = {...options.look, skin: v.skin};
    const outfit = options.outfit.map((g, index) => index ? g : {...g, color: v.shirt});
    const body = buildPerson({...options, look, outfit, quality: 'phone', lod: 2});
    body.group.name = v.id;
    body.group.traverse(m => { m.castShadow = false; });
    scene.add(body.group);
    return {body, skin: look.skin, shirt: outfit[0].color};
  });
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
