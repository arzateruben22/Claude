// Beyond the four footprint extracts, fictional low-rise frontage on the long arterial blocks (Blocks.ts builds it). No
// business POIs, invented street links or solid walls. Where two
// streets cross, the second street's row gives way to the first's whatever order the tiles load in, and a tile knows its
// neighbours' rows (the shade trees and the people keep clear of them: KitRules.ts). Each tile's are worked out when it is
// first asked for, never the whole city's at once.
import { onGrid, strip } from './GridSigns';
import { key, type Link, type StreetGraph } from './StreetGraph';
import { clear, lotClear, nearBuilding } from './Blocks';

export interface Row { seed:number; data:number[]; x:number; z:number; c:number; s:number; hw:number; hd:number; r:number; o:null; order:number }
interface Plan { slots:Map<number, Row[]>; rows:Map<number, Row[]> }
const plans = new WeakMap<StreetGraph, Plan>();
/** the metres between two buildings (separating axes; 0 or less: they overlap) */
function gap(a:Row, b:Row) {
  const dx = b.x - a.x, dz = b.z - a.z;
  let best = -Infinity;
  for (const [ux, uz] of [[a.c, -a.s], [a.s, a.c], [b.c, -b.s], [b.s, b.c]]) {
    const half = (o:Row) => o.hw * Math.abs(o.c * ux - o.s * uz) + o.hd * Math.abs(o.s * ux + o.c * uz);
    best = Math.max(best, Math.abs(dx * ux + dz * uz) - half(a) - half(b));
  }
  return best;
}
/** every slot of a tile clear of roads and mapped buildings, before the streets give way to each other */
function slotsAt(graph:StreetGraph, plan:Plan, id:number) {
  let list = plan.slots.get(id);
  if (list) return list;
  plan.slots.set(id, list = []);
  const roads = new Set<Link>();
  for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const road of graph.cells.get(id + a + 1000 * b) ?? []) roads.add(road);
  for (const road of roads) {
    if (!onGrid(road.label) || road.arrival || road.departure) continue;
    const p = road.path();
    // (the shopping streets: rows closer together and nearer the walk, so their windows light it)
    const row = strip(road.label), step = row ? 34 : 48;
    for (const side of road.twoWay ? [-1, 1] : [1]) for (let s = row ? 44 : 61, i = 0; s < p.len - (row ? 40 : 54); s += step, i++) {
      const seed = road.id * 37 + i * 17 + side;
      const q = p.at(s, side * (road.width + (row ? 17 + seed % 3 : 24 + seed % 6)));
      if (key(q.x, q.z) !== id) continue;
      if (q.x > -9550 && q.x < -3370 && q.z > -13900 && q.z < -7000) continue;
      if (nearBuilding(graph, id, q.x, q.z) || !clear(graph, q.x, q.z, row ? 14 : 19)) continue;
      if (graph.plantingEdge && Math.abs(graph.plantingEdge(q.x, q.z)) < 20) continue;
      // Alternate bays with stepped offices. Their widest half-diagonal
      // stays below 17 m, retaining an open sidewalk on the nearest edge.
      const data = [Math.round(q.x * 10), Math.round(q.z * 10), 125 + seed % 34, 197 + seed % 80,
        seed % 4 ? 55 + seed % 27 : 111 + seed % 59, Math.round(-q.h * 1000)];
      if (!lotClear(graph, data)) continue;
      const an = -data[5] / 1000, hw = data[2] / 20, hd = data[3] / 20;
      const me:Row = { seed, data, x: data[0] / 10, z: data[1] / 10, c: Math.cos(an), s: Math.sin(an), hw, hd, r: Math.hypot(hw, hd), o: null, order: road.id * 1000 + i * 2 + (side > 0 ? 1 : 0) };
      list.push(me);
    }
  }
  return list;
}
/** a tile's rows: a slot closer than 2 m to one of an earlier street gives way to it */
export function outerRows(graph:StreetGraph, id:number):Row[] {
  let plan = plans.get(graph);
  if (!plan) plans.set(graph, plan = { slots: new Map(), rows: new Map() });
  let rows = plan.rows.get(id);
  if (rows) return rows;
  const slots = slotsAt(graph, plan, id), around:Row[] = [];
  if (slots.length) for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) around.push(...slotsAt(graph, plan, id + a + 1000 * b));
  rows = slots.filter(me => !around.some(o => o.order < me.order && Math.hypot(o.x - me.x, o.z - me.z) < me.r + o.r + 2 && gap(me, o) < 2));
  plan.rows.set(id, rows);
  return rows;
}
