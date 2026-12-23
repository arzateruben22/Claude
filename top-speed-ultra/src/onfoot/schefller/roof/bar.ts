// The pergola bar: step up to the counter (or sit at it), pick from the sheet, and whoever is behind it makes it and
// sets it down; then it is in your hand, the page's own cups and boats (lot57/items.ts). Free, alcohol-free, and the
// same sheet as Diamond Boulevard's bar: while it is open its two callbacks are ours, and they go back as it shuts.
import * as THREE from 'three';
import type { Hud } from '../../lot57/hud';
import type { Player } from '../../lot57/player';
import { withFill } from '../../lot57/crowdview';
import { itemName, type Counter, type ItemId } from '../../lot57/items';
import { buildPerson, type Person } from '../../people';
import { staffPerson } from '../../cast';
import { ROOF_Y } from '../levels';
import { ROOF_BAR as B } from './plan';

export interface BarDeps {
  hud: Hud; player: Player; people: () => 'phone' | 'high';
  /** a copy of an item; put one in your hand; movement on or off while the sheet is up */
  /** 0 by day .. 1 after dark */
  dark: () => number;
  make: (id: ItemId) => THREE.Object3D; hold: (id: ItemId) => void; input: (on: boolean) => void;
}
export const BARTENDER = 'Paz';
const MENU: Counter = {
  id: 'bar', title: 'The Pergola · rooftop bar', hello: 'Hey, you found us. What are you drinking?', ready: '{item}. Mind the edge of the pool.', making: 'Making',
  items: [
    { id: 'yuzu', name: 'Yuzu lemonade', note: 'Bright and sour', kind: 'drink' },
    { id: 'agua', name: 'Cucumber-lime agua fresca', note: 'Blended cucumber and lime, a little sugar', kind: 'drink' },
    { id: 'jamaica', name: 'Agua de jamaica', note: 'Hibiscus, iced', kind: 'drink' },
    { id: 'tea', name: 'Jasmine iced tea', note: 'Unsweetened, over ice', kind: 'drink' },
    { id: 'pretzel', name: 'Soft pretzel', note: 'Salted, with house mustard', kind: 'food' },
  ],
};
/** the sheet's small print is Diamond Boulevard's; up here it is the building's (and back again as it shuts) */
const NOTE = 'On the house: the roof’s menu is fictional and free. Nothing here costs money or credits, and it is alcohol-free (you drove here).';
const S = B.staff;

export class RoofBar {
  person: Person | null = null; order: { stage: 'choosing' | 'making' | 'ready'; item: ItemId | null; t: number; dur: number; z: number; cup: THREE.Object3D | null } | null = null;
  served = 0; private x = S.x; private z = S.z; private turn = S.face; private sayT = 0; private back: [Hud['onOrderPick'], Hud['onOrderClose']] | null = null; private step = -1; private note: (() => void) | null = null; private v = new THREE.Vector3(); private fill = { value: new THREE.Color(0, 0, 0) };
  constructor(private d: BarDeps, private group: THREE.Group) {}
  build() {
    const p = this.person = buildPerson({ ...staffPerson(5160, 2, { kind: 'tee', color: 0xf3efe6, accent: 0xc21550, trousers: 0x22252a }), quality: this.d.people(), lod: 1 });
    p.group.name = 'roof-bartender'; p.group.position.set(this.x, 0, this.z); p.group.rotation.y = this.turn; p.group.userData.floor = ROOF_Y; p.play('idle'); this.group.add(p.group);
    const seen = new Set<THREE.Material>(); p.group.traverse((o) => { const m = (o as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined; if (m?.isMeshStandardMaterial && !seen.has(m)) { seen.add(m); withFill(m, this.fill); } });
  }
  /** what the buttons offer: your order when it waits in reach, else to order, standing at the counter or sat at it */
  offer(): 'Pick up' | 'Order' | null {
    const p = this.d.player, o = this.order; if (!this.person) return null;
    if (o?.stage === 'ready') return Math.hypot(p.x - B.setX, p.z - o.z) < 1.9 && p.x < B.x + 0.05 ? 'Pick up' : null;
    return !o && p.x < B.x + 0.05 && B.x - p.x < 1.5 && p.z > B.z0 - 0.6 && p.z < B.z1 + 0.6 ? 'Order' : null;
  }
  start() {
    const { hud, player: p } = this.d; if (this.offer() !== 'Order') return false; p.path = null;
    this.order = { stage: 'choosing', item: null, t: 0, dur: 0, z: Math.max(S.z0, Math.min(S.z1, p.z)), cup: null };
    this.back = [hud.onOrderPick, hud.onOrderClose]; hud.onOrderPick = (id) => { this.pick(id); }; hud.onOrderClose = () => this.shut(true);
    hud.openOrder(MENU, BARTENDER); const n = document.getElementById('menuItems')?.parentElement?.querySelector('.note'); if (n) { const was = n.textContent; this.note = () => { n.textContent = was; this.note = null; }; n.textContent = NOTE; } this.d.input(false); return true;
  }
  private shut(away: boolean) {
    const { hud } = this.d; hud.closeOrder(); this.note?.(); if (this.back) [hud.onOrderPick, hud.onOrderClose] = this.back; this.back = null; this.d.input(true); document.getElementById('view')?.focus({ preventScroll: true });
    if (away) { this.order = null; this.say('No rush.'); }
  }
  pick(id: ItemId) { const o = this.order; if (o?.stage !== 'choosing' || !MENU.items.some((i) => i.id === id)) return false; o.item = id; o.stage = 'making'; o.dur = 3.5 + (id.length % 3) * 0.7; this.step = -1; this.shut(false); this.say('Coming right up.'); return true; }
  take() {
    const o = this.order; if (this.offer() !== 'Pick up' || !o?.item) return false; o.cup?.removeFromParent(); this.order = null; this.served++;
    this.d.hold(o.item); this.d.hud.status(`Holding · ${itemName(o.item)}`, 'hold', 1); this.say('Enjoy.'); return true;
  }
  private say(line: string) { const s = 1.2 + line.length * 0.05; this.sayT = s; this.person?.say(line, s); this.d.hud.caption(BARTENDER, line, s + 0.6); }
  /** you left the roof: what you had asked for goes with it */
  cancel() { const o = this.order; if (!o) return; if (o.stage === 'choosing') this.shut(true); else this.d.hud.status(null); o.cup?.removeFromParent(); this.order = null; }
  update(dt: number) {
    const p = this.person, o = this.order, you = this.d.player; if (!p) return; this.sayT -= dt;
    const lamp = 0.42 * this.d.dark(); this.fill.value.setRGB(lamp, 0.74 * lamp, 0.48 * lamp);   // (the pergola's lamps on whoever is under them, after dark: as the street's people)
    const busy = o?.stage === 'making' && o.t < o.dur - 1.1, tx = busy ? S.workX : S.x, tz = o ? o.z : S.z, dx = tx - this.x, dz = tz - this.z, d = Math.hypot(dx, dz), go = d > 0.06, k = Math.min(1, (1.3 * dt) / Math.max(d, 1e-6));
    if (go) { this.x += dx * k; this.z += dz * k; } const want = go && d > 0.3 ? Math.atan2(dx, dz) : busy ? S.workFace : S.face, turn = Math.atan2(Math.sin(want - this.turn), Math.cos(want - this.turn)); this.turn += turn * Math.min(1, dt * 7);
    p.group.position.set(this.x, 0, this.z); p.group.rotation.y = this.turn; p.play(go && d > 0.3 ? 'walk' : this.sayT > 0 ? 'talk' : 'idle');
    p.lookAt(!busy && Math.hypot(you.x - this.x, you.z - this.z) < 6 ? you.eyePos(this.v) : null); p.update(dt);
    if (o?.stage !== 'making' || !o.item) return;
    if (d < 0.5 || o.t > 0) o.t += dt; const n = Math.min(50, Math.floor((o.t / o.dur) * 50)); if (n !== this.step) { this.step = n; this.d.hud.status(`${MENU.making} · ${itemName(o.item)}`, 'making', n / 50); }
    if (o.t < o.dur) return; o.stage = 'ready'; const c = o.cup = this.d.make(o.item); c.position.set(B.setX, B.setY, o.z); c.rotation.y = Math.PI + 0.25; this.group.add(c);
    this.d.hud.status(`Ready at ${B.label} · ${itemName(o.item)}`, 'ready', 1); this.say(MENU.ready.replace('{item}', itemName(o.item)));
  }
  dispose() { this.cancel(); const p = this.person; if (!p) return; p.group.removeFromParent(); p.group.traverse((o) => (o as THREE.SkinnedMesh).skeleton?.dispose()); p.dispose(); this.person = null; this.x = S.x; this.z = S.z; }
}
