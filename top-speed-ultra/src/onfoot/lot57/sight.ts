import type { Collider } from './collide';

const SIGHT = new Set(['wall', 'fence', 'gate', 'glass', 'door', 'building', 'truck', 'tank', 'sign', 'cage', 'generator']);
/** what you can't act through (or lob paint through): walls and the like (thin poles and posts don't count, a tank does;
 *  a parked car does neither: it is 1.4 m high) */
export const blocksSight = (o: Collider) => SIGHT.has(o.tag) || (o.tall && !(o.k === 'circ' && o.r < 0.5));
