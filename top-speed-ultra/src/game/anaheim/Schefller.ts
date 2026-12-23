// The Schefller in the drive (phase 1 "Outside"; owner-refs/briefs/schefller-exterior-2026-12-21.md): the shared
// plan's faces (src/onfoot/schefller/plan.ts) go into a street tile's batch, so the car and the walking page see
// one building. Blocks.ts calls schefller() in place of the mapped block's fitted lot. Doors shut, nothing inside.
import { INSIDE, SOFT, type Batch } from './StreetMesh';
import { ORIGIN } from '../../onfoot/lot57/coords';
import { shell, type Kind, type Sink } from '../../onfoot/schefller/plan';

const tone = (hex: number, k: number) => (Math.round(((hex >> 16) & 255) * k) << 16) | (Math.round(((hex >> 8) & 255) * k) << 8) | Math.round((hex & 255) * k);

/**
 * The plan's faces into a street batch: local metres become game metres, and each kind takes the batch's own
 * light. Glass takes the district's glazing (the sky by day, some offices lit after dark); a lit pane is a lit
 * face (a negative palette colour); a tube and a sign's own face are neon (light code 1: their own colour after
 * dark; a lit face or a floodlit one takes the street's warm light and a red or magenta sign turned peach, seen
 * in the first night frames); floodlit stone carries a share of light (Batch.uplight). `far` is for the stadium's batch, whose corners carry no light codes
 * (Batch.addStadium): there a tube is a plain lit face. `only` keeps some kinds and drops the rest.
 */
export function planSink(b: Batch, far = false, only?: (kind: Kind) => boolean): Sink {
  const X = ORIGIN.x, Z = ORIGIN.z;
  let seed = 0;
  const put = (kind: Kind, hex: number, v: number[]) => {
    if (only && !only(kind)) return;
    const q = v.length === 9 ? [...v, v[6], v[7], v[8]] : v.slice();
    for (let i = 0; i < 12; i += 3) { q[i] += X; q[i + 2] += Z; }
    // The building's own rooms (not the far batch's): dark glass by day, and after dark the street's warm light at
    // the lamp's own strength (the colour's brightness), with no flat tan pane at noon.
    if (kind === 'lit' && !far) {
      const L = Math.round(Math.min(255, 0.3 * ((hex >> 16) & 255) + 0.59 * ((hex >> 8) & 255) + 0.11 * (hex & 255)) * 1.08);
      b.quad(0x2b3640, ...q); b.uplight(Math.min(255, L), Math.min(255, L)); return;
    }
    const c = kind === 'lit' ? tone(hex, 0.68) : hex;
    if (v.length === 9 && (kind === 'wall' || kind === 'trim' || kind === 'glass')) { b.triangle(c, ...q.slice(0, 9)); return; }
    b.quad(kind === 'lit' || (kind === 'neon' && far) ? -c : c, ...q);
    if (kind === 'glass' && !far) b.glazing(Math.hypot(q[3] - q[0], q[5] - q[2]), seed++, true);
    // (shop and lobby glass: the same bays with the lights on inside)
    else if (kind === 'shop') { b.uplight(1, 1); b.glazing(Math.hypot(q[3] - q[0], q[5] - q[2]), seed++, true); }
    else if ((kind === 'neon' || kind === 'glow' || kind === 'line') && !far) b.code(1, (seed++ * 37) % 1024);   // its own light, in its own colour
    // (a recess under its own lamp: the tube's light at a share of its strength, Batch.SOFT; paint by day)
    else if ((kind === 'mark' || kind === 'board') && !far) b.code(1, INSIDE);   // (the corner sign: lit from inside)
    else if (kind === 'warm') b.code(1, SOFT + Math.round(1024 * (q[1] === q[4] && q[4] === q[7] ? 0.95 : 0.62)));
    else if (kind === 'flood') b.code(1, SOFT + 470);   // (washed in its own orange: the street's warm light would turn it cream)
    else if (kind === 'glow') b.uplight(190, 190);
    else if (kind === 'wash') b.uplight(96, 70);
  };
  return { quad: put, tri: put };
}

/** the building: its shell on every preset, the frames, rails and joints as close-up trim, the tubes' white cores */
export function schefller(b: Batch) {
  shell(planSink(b), 0);
  // (the corner sign's pale cores are light like the tubes': with them, not in the close-up trim)
  b.near(() => shell(planSink(b, false, (kind) => kind !== 'neon' && kind !== 'line'), 1));
  shell(planSink(b, false, (kind) => kind === 'neon' || kind === 'line'), 1);
}
