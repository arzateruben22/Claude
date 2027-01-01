// The bar's new animation clips (PROJECT_OC_SPORTS_BAR.md, "Who changes src/onfoot/people/"): drink, eat, three dances
// (sway, two-step, arm pump), cheer, groan and clap, as an external pose layer over the people builder's rig. The
// builder isn't edited before E0. After person.update(dt), the layer finds the skeleton (the first SkinnedMesh in
// person.group), looks bones up by name (never by index, so new finger bones don't throw it off) and blends its own
// rotations onto them; anim.ts rewrites every bone on each update, so nothing accumulates. Every level of detail is
// bound to the one skeleton, so a clip plays the same at LOD 0, 1 and 2. `upper` makes a clip an upper-body overlay
// (spine, chest, arms and head only), so a seated person can cheer, clap, drink or eat without leaving the seat.
// Rotations are about each bone's rest-frame axes (+x the person's left, +y up, +z forward), as the builder's own
// clips and Lot 57's hold pose (lot57/npcs.ts) use them. At E0 these become AnimNames in people/anim.ts.
import * as THREE from 'three';
import type { Person } from '../../people';
import { holds, type HandPoseName } from '../../blocky/grip';
import { bring } from '../hold-pose';
import { advanceBeat,musicBeat,songTempo } from '../dance-clock';

const extraDances=['nod','heel-pulse','body-roll','side-rock','shoulder-shuffle'] as const;
const jobs=['pour','serve','dj','admit'] as const;
export type ClipName = typeof extraDances[number] | typeof jobs[number] | 'drink' | 'eat' | 'sway' | 'two-step' | 'arm-pump' | 'cheer' | 'groan' | 'clap' | 'wipe' | 'pool-stance' | 'pool-shot' | 'dart-throw' | 'shuffle-slide' | 'party' | 'party-small' | 'shake';
export const CLIPS: ClipName[] = ['drink', 'eat', 'sway', 'two-step', 'arm-pump', 'cheer', 'groan', 'clap'];
export const DANCES: ClipName[] = ['sway', 'two-step', 'arm-pump', ...extraDances];
/** how long each runs (seconds), or a loop */
export const CLIP_SECONDS: Record<ClipName, number | 'loop'> = {
  nod:'loop','heel-pulse':'loop','body-roll':'loop','side-rock':'loop','shoulder-shuffle':'loop',
  pour:2.8,serve:2.3,dj:'loop',admit:2.5,
  drink: 2.4, eat: 2.2, sway: 'loop', 'two-step': 'loop', 'arm-pump': 'loop', cheer: 1.8, groan: 1.6, clap: 2.2, wipe: 'loop', 'pool-stance': 'loop', 'pool-shot': 1.1, 'dart-throw': 1.0, 'shuffle-slide': 1.3, party: 'loop', 'party-small': 'loop', shake: 1.4 };
/** (owner, 2026-12-16: engine/onfoot-social.ts) the party guest's dance (hops, arm pumps, a bounce and a little
 *  shuffle; 'party-small' is the reduced-motion one: no hops, no shuffle, smaller arms) and the others' eye-roll head
 *  shake. Both venues: Lot 57's crowd and the bar's play them through this same layer */
export const SOCIAL_CLIPS: ClipName[] = ['party', 'party-small', 'shake'];
/** S2b's game clips: the pool stance (a loop while aiming) and shot, the dart throw and the shuffleboard slide */
export const GAME_CLIPS: ClipName[] = ['pool-stance', 'pool-shot', 'dart-throw', 'shuffle-slide'];
/** the staff's work pose (wiping down, pouring): not one of the plan's guest clips, the bar's own for its staff */
export const STAFF_CLIPS: ClipName[] = ['wipe', ...jobs];

const DEG = Math.PI / 180;
const BONE_NAMES = ['root', 'hips', 'spine', 'chest', 'neck', 'head', 'clavL', 'clavR', 'armL', 'armR', 'foreL', 'foreR', 'handL', 'handR', 'fingL', 'fingR', 'thighL', 'thighR', 'shinL', 'shinR', 'footL', 'footR'] as const;
type BoneKey = typeof BONE_NAMES[number];
type Bones = Partial<Record<BoneKey, THREE.Bone>>;
interface Playing { name: ClipName; style:ClipName; beat:number; t: number; dur: number; upper: boolean; phase: number; tempo: number; jump: number; out: number; near: number; nearT: number }

const _q = new THREE.Quaternion(), _t = new THREE.Quaternion(), _ax = new THREE.Vector3();
/** scratch for arm() and fore(): each result is used (slerped onto its bone) before the next call */
const _arm = new THREE.Quaternion(), _fore = new THREE.Quaternion();
const qa = (x: number, y: number, z: number, ang: number, out = _q) => out.setFromAxisAngle(_ax.set(x, y, z).normalize(), ang);
const smooth = (x: number) => { const c = Math.min(1, Math.max(0, x)); return c * c * (3 - 2 * c); };

// The pose helpers, hoisted out of apply() so a frame makes no closures and no quaternions: apply() sets the person's
// bones, the clip's weight and the rig's arm angle here first.
let cB: Bones = {}, cK = 0, cA = 0;
/** a venue has gone: let go of the last person posed */
export const dropPose = () => { cB = {}; };
/** blend a bone toward a rotation */
function set(bn: BoneKey, q: THREE.Quaternion, w = cK) { const b = cB[bn]; if (b) b.quaternion.slerp(q, w); }
/** turn a bone by an angle about an axis, scaled by the weight */
function mul(bn: BoneKey, x: number, y: number, z: number, ang: number, w = cK) { const b = cB[bn]; if (b && Math.abs(ang * w) > 1e-6) b.quaternion.multiply(qa(x, y, z, ang * w, _t)); }
/** the upper arm: out to the side by `side` degrees from hanging, forward by `fwd`, turned in by `turn` */
function arm(s: 1 | -1, side: number, fwd: number, turn: number) {
  const q = _arm.setFromAxisAngle(_ax.set(0, 0, 1), s * (cA - side * DEG));
  q.multiply(qa(1, 0, 0, -fwd * DEG, _t)).multiply(qa(0, 1, 0, s * turn * DEG, _t));
  return q;
}
/** the forearm bent by `flex` degrees */
const fore = (s: 1 | -1, flex: number) => qa(Math.cos(cA), -s * Math.sin(cA), 0, -flex * DEG, _fore);

// In a clap, two independent arm angles produce a different palm gap
// for every shoulder width. Aim the wrists at one chest-relative plane
// and align the palm normals there. Keep the room's current arm bend
// as the elbow direction, including when the actor is seated.
const approach = new THREE.Vector3(), mid = new THREE.Vector3(), mark = new THREE.Vector3();
const centreQ = new THREE.Quaternion(), localQ = new THREE.Quaternion(), facing = new THREE.Quaternion();
function clap(p: Person, t: number, ph: number, tempo: number) {
  const {chest,armL,armR}=cB;
  if(!chest||!armL||!armR)return;
  const d=p.rig.dims, reach=d.upperArm+d.foreArm;
  const cycle=2*Math.PI*2.5*t*tempo+ph;
  const recoil=.5-.5*Math.cos(cycle);
  const spread=smooth((recoil-.035)/.97);
  const wave=Math.sin(.47*cycle+ph), carry=Math.sin(cycle-.37);
  mul('chest',1,0,0,(1.8*carry-1.5)*DEG);
  mul('chest',0,1,0,2.4*DEG*wave);
  mul('head',1,0,0,(-3.5+1.6*Math.sin(cycle-.72))*DEG);
  mul('clavL',0,0,1,(2.4-1.8*spread)*DEG);
  mul('clavR',0,0,1,(-3.1+2.6*spread)*DEG);
  chest.getWorldQuaternion(centreQ);
  armL.getWorldPosition(mid);armR.getWorldPosition(mark);
  mid.lerp(mark,.5);
  for(let i=0;i<2;i++){
    const sd=i?-1:1, upper=i?armR:armL, forearm=i?cB.foreR:cB.foreL, hand=i?cB.handR:cB.handL;
    if(!forearm||!hand)continue;
    // Blend from the original wrist, before posing the elbow. Taking
    // that sample later would move it twice during entry and release.
    if(cK<1)hand.getWorldPosition(approach);
    // Sculpted hands publish their grip plane. A block palm is .84 of
    // the sleeve width and the sleeve starts 4 mm beyond the chest.
    const half=hand.userData.palm??.84*(d.shoulderX-d.chestHalf-.004);
    const side=sd*(half+.0007+reach*spread*(i?.27:.19));
    mark.set(side+reach*.023*wave,reach*(-.29+.027*wave+.015*carry),
      reach*(.64+.013*carry-.025*spread)).applyQuaternion(centreQ).add(mid);
    set(i?'armR':'armL',arm(i?1:-1,10,41,44));
    set(i?'foreR':'foreL',fore(i?1:-1,79));
    if(cK<1)mark.lerp(approach,1-cK);
    bring(upper,forearm,hand,mark);
    // Undo the arm's A-pose angle before tipping the fingers upwards.
    // Release the wrists a fraction after the elbows have separated.
    facing.copy(centreQ)
      .multiply(qa(1,0,0,-2.06-.12*wave-.062*sd*spread,_t))
      .multiply(qa(0,0,1,-sd*cA,_t));
    forearm.getWorldQuaternion(localQ);
    hand.quaternion.slerp(localQ.invert().multiply(facing),cK);
    set(i?'fingR':'fingL',_t.identity());
  }
}

/** how a sculpted hand's own fingers lie in a clip: the left hand, the right (blocky/grip.ts; every character a player can be has them, nobody else) */
const FINGERS: Partial<Record<ClipName, [HandPoseName | null, HandPoseName | null]>> = { cheer: ['fist', 'fist'], clap: ['open', 'open'], groan: ['lap', 'lap'], wipe: ['lap', 'lap'], 'pool-stance': ['open', 'stick'], 'pool-shot': ['open', 'stick'], 'dart-throw': [null, 'pinch'], 'shuffle-slide': [null, 'bowl'], party: ['fist', 'fist'], 'party-small': ['fist', 'fist'], 'arm-pump': [null, 'fist'], eat: [null, 'pinch'] };

/** a drink's (or a bite's) way up over 0.8 s, held, and down over the last 0.7 s */
const sipUp = (c: Playing) => smooth(c.t / 0.8) * smooth((c.dur - c.t) / 0.7);

export class ClipLayer {
  private bones = new WeakMap<Person, Bones>();
  private on = new Map<Person, Playing>();
  /** start a clip; `upper` keeps the legs and the root as the builder posed them (a seated person) */
  play(p: Person, name: ClipName, o: { upper?: boolean; seconds?: number; tempo?: number; phase?: number; jump?: number } = {}) {
    const d = CLIP_SECONDS[name], was = this.on.get(p);
    // (a party dance started again, say from the walk to dancing in place, keeps how near people it is)
    const near = was && was.out === 0 && (was.name === 'party' || was.name === 'party-small') ? was.near : 0, nearT = was && was.out === 0 ? was.nearT : 0;
    // Older venue callers select from the first three entries. Keep
    // their requested action name for staffing, logging and ownership,
    // while assigning unchoreographed guests a stable variant.
    const request=DANCES.indexOf(name);
    const guest=o.seconds!==undefined&&o.phase===undefined&&request>=0&&request<3;
    const style=guest?DANCES[(request+Math.abs(Math.trunc(p.options.seed)%DANCES.length))%DANCES.length]:name;
    const current=musicBeat();
    const beat=Number.isFinite(current)?current:0;
    this.on.set(p, { name,style,beat, t: 0, dur: o.seconds ?? (d === 'loop' ? Infinity : d), upper: !!o.upper, phase: o.phase ?? (p.options.seed % 17) * 0.37, tempo: o.tempo ?? 1 + ((p.options.seed % 7) - 3) * 0.02, jump: o.jump ?? 0, out: 0, near, nearT });
  }
  /** (repair, 2026-12-16: the owner's "never touching anyone") the party dance near someone (within about 1.5 m):
   *  the fist pumps go up over the head, not forward (and the small dance's arms come in to the sides). The venue
   *  sets it a frame; the arms ease across in about a quarter second */
  near(p: Person, on: boolean) { const c = this.on.get(p); if (c) c.nearT = on ? 1 : 0; }
  /** the near setting asked for (true while near someone) */
  nearing(p: Person) { return (this.on.get(p)?.nearT ?? 0) > 0.5; }
  /** how far across to the near arms the dance is now (0 open, 1 near) */
  nearness(p: Person) { return this.on.get(p)?.near ?? 0; }
  /** stop a person's clip (it eases out over 0.3 s) */
  stop(p: Person) { const c = this.on.get(p); if (c && c.out === 0) c.out = 0.3; }
  playing(p: Person): ClipName | null { return this.on.get(p)?.name ?? null; }
  /** how far a sip, a toast or a gulp of water has the hand up at the mouth now, 0 to 1 (0: no `drink` clip) */
  sipping(p: Person): number { const c = this.on.get(p); return c?.name === 'drink' ? sipUp(c) * (c.out > 0 ? smooth(c.out / 0.3) : 1) : 0; }
  private boats = new WeakSet<Person>();
  /** she or he has the basket in the other hand (hold-pose.ts): a bite is then that hand's and the head's, this clip's arm stays down */
  boat(p: Person, yes: boolean) { if (yes) this.boats.add(p); else this.boats.delete(p); }
  /** the same of a bite (the `eat` clip) */
  biting(p: Person): number { const c = this.on.get(p); return c?.name === 'eat' ? sipUp(c) * (c.out > 0 ? smooth(c.out / 0.3) : 1) : 0; }
  forget(p: Person) { this.on.delete(p); this.bones.delete(p); }
  private find(p: Person): Bones {
    let b = this.bones.get(p);
    if (b) return b;
    b = {};
    let sk: THREE.Skeleton | null = null;
    p.group.traverse((o) => { if (!sk && (o as THREE.SkinnedMesh).isSkinnedMesh) sk = (o as THREE.SkinnedMesh).skeleton; });
    for (const n of BONE_NAMES) {
      const bone = (sk as THREE.Skeleton | null)?.getBoneByName(n) ?? (p.group.getObjectByName(n) as THREE.Bone | undefined);
      if (bone) b[n] = bone;
    }
    this.bones.set(p, b);
    return b;
  }
  /** advance a person's clip by dt and blend it onto the bones; call right after person.update(dt). Returns the
   *  clip's weight (0 when nothing plays) */
  apply(p: Person, dt: number): number {
    const c = this.on.get(p); if (!c) return 0;
    c.t += dt;
    if (c.out > 0) { c.out -= dt; if (c.out <= 0) { this.on.delete(p); return 0; } }
    if (c.t >= c.dur) { this.on.delete(p); return 0; }
    if (c.name === 'eat' && this.boats.has(p)) return 0;
    const k = c.out > 0 ? smooth(c.out / 0.3) : smooth(c.t / 0.3) * (c.dur === Infinity ? 1 : smooth((c.dur - c.t) / 0.3));
    c.near += (c.nearT - c.near) * Math.min(1, dt * 6);
    const B = this.find(p), a = p.rig.armAngle;
    cB = B; cK = k; cA = a; const lie = FINGERS[c.name]; if (lie && k > 0.3) { if (lie[0]) holds(B.handL, lie[0]); if (lie[1]) holds(B.handR, lie[1]); }
    const ph=c.phase;
    const synced=DANCES.includes(c.style)||c.style==='party'||c.style==='party-small'||c.style==='dj';
    const song=synced?musicBeat():NaN;
    if(synced)c.beat=advanceBeat(c.beat,dt,Number.isFinite(song)?songTempo():2*c.tempo,song);
    const beat=c.beat*Math.PI*2+Math.sin(ph)*.21;
    const root = B.root;
    switch (c.style) {
      case 'drink': case 'eat': {
        // the right hand up to the mouth and down again (Lot 57's hold pose with the sip brought in)
        // (S2a's look: Lot 57's sip pose brought the hand to the chest, not the mouth, so the elbow comes further
        // forward, the arm turns in less and the elbow bends more)
        const lift = c.name === 'drink' ? 1 : 0.9, e = sipUp(c);
        set('armR', arm(1, 12 - 2 * e, 16 + 44 * e * lift, 16 - 6 * e));
        set('foreR', fore(1, 80 + 68 * e * lift));
        // A small swallow follows the tilt. Engage the neck after the
        // elbow has arrived and settle before the arm starts down.
        const swallow=smooth((c.t-.89)/.2)*smooth((1.52-c.t)/.27)*e;
        mul('neck',1,0,0,(c.name==='drink'?3.8:-2.7)*DEG*swallow);
        mul('chest',1,0,0,-1.7*DEG*swallow);
        mul('clavR',0,0,1,-3.7*DEG*e);
        mul('clavL',0,0,1,1.6*DEG*swallow);
        mul('head', 1, 0, 0, (c.name === 'drink' ? -12 : 6) * DEG * e);
        break;
      }
      case 'cheer': {
        // both arms up in a V and pumping, the chest open, the head up; a jump for the active
        const pump = 10 * Math.sin(Math.PI * 2 * 2.6 * c.t + ph);
        set('armR', arm(1, 150 + pump, 18, 0)); set('armL', arm(-1, 150 - pump, 18, 0));
        set('foreR', fore(1, 22)); set('foreL', fore(-1, 22));
        mul('chest', 1, 0, 0, -7 * DEG); mul('head', 1, 0, 0, -12 * DEG);
        if (!c.upper && root && c.jump > 0) root.position.y += c.jump * Math.max(0, Math.sin(Math.PI * 2 * 1.4 * c.t)) * k;
        break;
      }
      case 'groan': {
        // hands to the head, the head down, then sitting back
        const back = smooth((c.t - c.dur * 0.6) / (c.dur * 0.4));
        set('armR', arm(1, 34, 136 - 40 * back, 30)); set('armL', arm(-1, 34, 136 - 40 * back, 30));
        set('foreR', fore(1, 142)); set('foreL', fore(-1, 142));
        mul('head', 1, 0, 0, 14 * DEG * (1 - back)); mul('chest', 1, 0, 0, (8 - 14 * back) * DEG); mul('spine', 1, 0, 0, -4 * DEG * back);
        break;
      }
      case 'clap':
        clap(p,c.t,ph,c.tempo);
        break;
      case 'sway': {
        const sw = Math.sin(beat / 2), bob = Math.abs(Math.sin(beat / 2));
        if (!c.upper) mul('hips', 0, 0, 1, 7 * DEG * sw);
        mul('spine', 0, 0, 1, -4 * DEG * sw); mul('chest', 0, 0, 1, -3 * DEG * sw);
        set('armR', arm(1, 16, 30 + 6 * sw, 14)); set('armL', arm(-1, 16, 30 - 6 * sw, 14));
        set('foreR', fore(1, 72 + 8 * sw)); set('foreL', fore(-1, 72 - 8 * sw));
        mul('head', 0, 0, 1, 4 * DEG * sw); mul('head', 1, 0, 0, 4 * DEG * bob);
        if (!c.upper) p.dance(0.035 * sw * k, 0.025 * bob * k, 0);
        break;
      }
      case 'two-step': {
        const st=Math.sin(beat/2),trail=Math.sin(beat/2-.34),snap=Math.sin(beat/2-.67);
        set('armR',arm(1,16+3*trail,20-15*trail,9));
        set('armL',arm(-1,14-3*trail,24+13*trail,13));
        set('foreR',fore(1,61+14*snap));set('foreL',fore(-1,54-11*snap));
        mul('handL',0,0,1,-9*DEG*snap);mul('handR',1,0,0,7*DEG*trail);
        mul('spine',0,0,1,-3.1*DEG*st);mul('chest',0,1,0,8*DEG*trail);
        mul('head',1,0,0,3.4*DEG*Math.cos(beat-.36));
        if (!c.upper) {
          mul('hips', 0, 1, 0, -4 * DEG * st);
          p.dance(0.11 * st * k, 0.02 * Math.abs(Math.sin(beat)) * k, 0.075 * st * Math.abs(st) * k);
        }
        break;
      }
      case 'nod': case 'heel-pulse': case 'body-roll': case 'side-rock': case 'shoulder-shuffle': {
        const shift=Math.sin(beat*.5),lag=Math.sin(beat*.5-.39),trail=Math.sin(beat*.5-.78);
        const down=(1+Math.cos(beat))*.5;
        const nod=c.style==='nod',pulse=c.style==='heel-pulse',roll=c.style==='body-roll',rock=c.style==='side-rock';
        const weight=nod?.009:pulse?.041:roll?.028:rock?.085:.053;
        const depth=nod?.003:pulse?.034:roll?.021:rock?.018:.015;
        const knee=pulse?.047:rock?.036:0;
        if(!c.upper) {
          mul('hips',0,1,0,(nod?0:roll?10:rock?-6:4)*DEG*shift);
          mul('hips',0,0,1,(nod?0:rock?5:2.5)*DEG*shift);
          p.dance(weight*shift*k,depth*down*k,knee*shift*Math.abs(shift)*k);
        }
        mul('spine',1,0,0,(roll?7*Math.cos(beat*.5-.18):nod?1.3:2.4)*DEG*down);
        mul('chest',0,0,1,(nod?1.5:roll?-6:rock?-5:7)*DEG*lag);
        mul('chest',0,1,0,(nod?1.1:roll?-9:rock?5:pulse?-3:-7)*DEG*trail);
        mul('head',1,0,0,(nod?7:roll?3:pulse?5.4:4)*DEG*Math.cos(beat-.37));
        mul('head',0,0,1,(nod?-1:roll?4:-2.7)*DEG*trail);
        if(nod)break;
        const l=pulse?9:roll?15:rock?17:24, f=pulse?22:roll?32:rock?16:31;
        const pend=pulse?9:roll?8:rock?15:22;
        mul('clavL',0,0,1,(pulse?3:roll?4:rock?2.5:8)*DEG*lag);
        mul('clavR',0,0,1,(pulse?2:roll?4:rock?3:8)*DEG*lag);
        set('armR',arm(1,l+4*lag,f-pend*lag,12));
        set('armL',arm(-1,l+3-3*trail,f+pend*.84*trail,9));
        set('foreR',fore(1,(rock?44:roll?59:75)+12*trail));
        set('foreL',fore(-1,(rock?49:roll?66:71)-14*trail));
        mul('handR',1,0,0,11*DEG*trail);mul('handL',0,0,1,-6*DEG*trail);
        break;
      }
      case 'pour': case 'serve': case 'admit': case 'dj': {
        const dj=c.style==='dj',door=c.style==='admit',pour=c.style==='pour';
        const up=dj?1:smooth((c.t-.19)/.57)*smooth((c.dur-c.t-.21)/.59);
        const reach=dj?Math.sin(beat/4):smooth((c.t-.48)/.46)*smooth((c.dur-c.t-.34)/.61);
        const turn=dj?Math.sin(beat*.5-.3):Math.sin(c.t*2.4);
        mul('spine',1,0,0,(door?-2.1:dj?7:5.3)*DEG*up);
        mul('chest',0,1,0,(door?-19*reach:dj?7*turn:6.3*up)*DEG);
        mul('head',1,0,0,(door?4*turn:dj?9+4*Math.cos(beat-.31):11)*DEG*up);
        mul('head',0,1,0,(door?13*reach:dj?-9*turn:4.5*up)*DEG);
        set('armR',arm(1,door?17+39*reach:pour?24:dj?19+5*turn:14,door?23:pour?51:dj?48+7*reach:36+18*reach,door?-6:15),k*up);
        set('foreR',fore(1,door?51-22*reach:pour?66:dj?35+9*turn:63-32*reach),k*up);
        mul('handR',0,0,1,(pour?47*reach:dj?18*turn:door?-14*reach:7)*DEG);
        set('armL',arm(-1,dj?24:16,dj?68:pour?37:door?8:36,16),k*up);
        set('foreL',fore(-1,dj?96:pour?61:door?33:71),k*up);
        break;
      }
      case 'wipe': {
        // the right hand wiping small circles on the counter, the left resting on it
        const w = Math.PI * 2 * 0.9 * c.t + ph;
        set('armR', arm(1, 12 + 4 * Math.sin(w), 40 + 7 * Math.sin(w), 22 + 9 * Math.cos(w))); set('foreR', fore(1, 52 + 6 * Math.cos(w)));
        set('armL', arm(-1, 10, 32, 12)); set('foreL', fore(-1, 62));
        mul('chest', 1, 0, 0, 5 * DEG); mul('head', 1, 0, 0, 8 * DEG);
        break;
      }
      case 'pool-stance': case 'pool-shot': {
        // bent over the rail: the hips and chest forward, the head up along the cue; the left (bridge) arm forward on
        // the cloth, the right (cue) arm's upper arm back and up with the forearm hanging. The shot swings the
        // forearm through (back over 0.35 s, through by 0.55 s, held, then up out of the stance over the last 0.3 s)
        let swing = 0;
        if (c.name === 'pool-shot') { const t = c.t; swing = t < 0.35 ? -0.5 * smooth(t / 0.35) : t < 0.55 ? -0.5 + 1.5 * smooth((t - 0.35) / 0.2) : 1; }
        const up = c.name === 'pool-shot' ? 1 - smooth((c.t - (c.dur - 0.3)) / 0.3) : 1;
        mul('hips', 1, 0, 0, 22 * DEG * up); mul('thighL', 1, 0, 0, -22 * DEG * up); mul('thighR', 1, 0, 0, -22 * DEG * up); mul('spine', 1, 0, 0, 18 * DEG * up); mul('chest', 1, 0, 0, 16 * DEG * up);
        mul('neck', 1, 0, 0, -20 * DEG * up); mul('head', 1, 0, 0, -26 * DEG * up);
        set('armL', arm(-1, 14, 70 * up, 18 * up)); set('foreL', fore(-1, 18 + 30 * (1 - up)));
        set('armR', arm(1, 16, -18 * up + 10, -6)); set('foreR', fore(1, 96 - 40 * swing * up));
        if (!c.upper) { legs(B, a, 10 * up, 4 * up, k); mul('thighL', 1, 0, 0, -6 * DEG * up); }
        break;
      }
      case 'dart-throw': {
        // the dart up by the eye, the elbow up and still; the forearm cocks back and snaps forward at 0.45 s, then the
        // follow-through and down
        const t = c.t, cock = t < 0.3 ? smooth(t / 0.3) : t < 0.45 ? 1 : Math.max(0, 1 - (t - 0.45) / 0.12);
        const down = smooth((t - 0.7) / 0.3);
        set('armR', arm(1, 14, 82 - 30 * down, 4)); set('foreR', fore(1, (40 + 85 * cock) * (1 - 0.5 * down)));
        set('armL', arm(-1, 18, 12, 10)); set('foreL', fore(-1, 40));
        mul('chest', 1, 0, 0, 5 * DEG); mul('spine', 0, 1, 0, 8 * DEG); mul('head', 1, 0, 0, -3 * DEG);
        if (!c.upper) legs(B, a, 6, 0, k);
        break;
      }
      case 'shuffle-slide': {
        // a lean over the near end and a long push: the right arm forward and down along the board, the forearm
        // straightening through the release at 0.6 s, then holding the follow-through and standing up
        const t = c.t, push = smooth(t / 0.6), up = 1 - smooth((t - 0.95) / 0.35);
        mul('hips', 1, 0, 0, 14 * DEG * up); mul('thighL', 1, 0, 0, -14 * DEG * up); mul('thighR', 1, 0, 0, -14 * DEG * up); mul('spine', 1, 0, 0, 12 * DEG * up); mul('chest', 1, 0, 0, 10 * DEG * up); mul('head', 1, 0, 0, -18 * DEG * up);
        set('armR', arm(1, 8, (30 + 42 * push) * up, 6)); set('foreR', fore(1, (60 - 52 * push) * up + 10));
        set('armL', arm(-1, 16, 20 * up, 8)); set('foreL', fore(-1, 50));
        if (!c.upper) legs(B, a, 16 * up, 8 * up, k);
        break;
      }
      case 'party': {
        // bouncy and goofy, following the room: alternate fists pumped high, the chest bouncing and swaying, the
        // head bobbing, a little shuffle side to side and (standing) a hop on every other beat
        const B2 = beat, s = Math.sin(B2 / 2), bob = Math.abs(Math.sin(B2));
        const upR = Math.max(0, s), upL = Math.max(0, -s), nr = c.near, op = 1 - nr;
        // (repair) open: the fists pumped from the chest (a forearm forward) to high; near someone: both hands stay up
        // over the shoulders and pump higher ("raise the roof"), nothing reaching forward
        set('armR', arm(1, op * (40 + 115 * upR) + nr * (128 + 34 * upR), op * 22 + nr * 3, 8)); set('foreR', fore(1, op * (95 - 60 * upR) + nr * (38 - 24 * upR)));
        set('armL', arm(-1, op * (40 + 115 * upL) + nr * (128 + 34 * upL), op * 22 + nr * 3, 8)); set('foreL', fore(-1, op * (95 - 60 * upL) + nr * (38 - 24 * upL)));
        mul('chest', 1, 0, 0, -6 * DEG * bob); mul('spine', 0, 0, 1, 7 * DEG * s); mul('chest', 0, 1, 0, 10 * DEG * s);
        mul('head', 1, 0, 0, 9 * DEG * bob); mul('head', 0, 0, 1, -6 * DEG * s);
        if (!c.upper) {
          p.dance(0.07 * s * k, 0.035 * bob * k, 0.06 * s * Math.abs(s) * k);
          if (root && c.jump > 0) root.position.y += c.jump * Math.max(0, Math.sin(B2)) * k;
        }
        break;
      }
      case 'party-small': {
        // (reduced motion) the same mood, smaller: the arms swing at the chest, a gentle bounce, no hops or shuffle
        const B2 = beat, s = Math.sin(B2 / 2), bob = Math.abs(Math.sin(B2)), nr = c.near, op = 1 - nr;
        // (near someone: the arms in at the sides, a little swing, nothing forward)
        set('armR', arm(1, op * (22 + 14 * Math.max(0, s)) + nr * (12 + 6 * Math.max(0, s)), op * 34 + nr * 6, 12)); set('foreR', fore(1, op * 82 + nr * 28));
        set('armL', arm(-1, op * (22 + 14 * Math.max(0, -s)) + nr * (12 + 6 * Math.max(0, -s)), op * 34 + nr * 6, 12)); set('foreL', fore(-1, op * 82 + nr * 28));
        mul('spine', 0, 0, 1, 3 * DEG * s); mul('head', 1, 0, 0, 4 * DEG * bob);
        if (!c.upper) p.dance(0, 0.012 * bob * k, 0);
        break;
      }
      case 'shake': {
        // an eye-roll and a slow head shake: the head tips back and rolls, then shakes no twice, the shoulders drop
        const e = smooth(c.t / 0.25) * smooth((c.dur - c.t) / 0.3), roll = Math.sin(Math.min(1, c.t / 0.5) * Math.PI);
        mul('head', 1, 0, 0, -12 * DEG * roll * e); mul('head', 0, 0, 1, 8 * DEG * roll * e);
        mul('head', 0, 1, 0, 16 * DEG * Math.sin(Math.PI * 2 * 1.7 * Math.max(0, c.t - 0.45)) * smooth((c.t - 0.45) / 0.2) * e);
        mul('chest', 1, 0, 0, 5 * DEG * e); mul('neck', 1, 0, 0, 3 * DEG * e);
        break;
      }
      case 'arm-pump': {
        const pump = Math.sin(beat), bob = Math.abs(Math.sin(beat));
        set('armR', arm(1, 158 - 16 * pump, 20, 0)); set('foreR', fore(1, 30 + 22 * Math.max(0, pump)));
        set('armL', arm(-1, 16, 26, 16)); set('foreL', fore(-1, 84));
        mul('head', 1, 0, 0, 7 * DEG * bob); mul('chest', 1, 0, 0, -3 * DEG * bob);
        if (!c.upper) p.dance(0, 0.03 * bob * k, 0);
        break;
      }
    }
    if (!c.upper && p.settle && GAME_CLIPS.includes(c.name)) p.settle();
    return k;
  }
  /** for the check: the clip's weight on a person and how far it has turned the right upper arm and the chest from
   *  the builder's own pose (radians), measured by running the builder's update and then the layer */
  probe(p: Person, name: ClipName, at: number, upper = false) {
    const B = this.find(p);
    p.update(0.0001);
    const before = { armR: B.armR?.quaternion.clone(), chest: B.chest?.quaternion.clone(), hips: B.hips?.quaternion.clone() };
    this.play(p, name, { upper, seconds: CLIP_SECONDS[name] === 'loop' ? 10 : undefined });
    const c = this.on.get(p)!; c.t = Math.min(at, (c.dur === Infinity ? 10 : c.dur) - 0.31);
    const k = this.apply(p, 0);
    const ang = (x?: THREE.Quaternion, y?: THREE.Quaternion) => (x && y ? 2 * Math.acos(Math.min(1, Math.abs(x.dot(y)))) : 0);
    const out = { clip: name, weight: +k.toFixed(3), armR: +ang(before.armR, B.armR?.quaternion).toFixed(3), chest: +ang(before.chest, B.chest?.quaternion).toFixed(3), hips: +ang(before.hips, B.hips?.quaternion).toFixed(3), bones: Object.keys(B).length };
    this.on.delete(p);
    return out;
  }
}
/** bend both knees by the given degrees (thigh forward, shin back, foot level), blended by k */
function legs(B: Bones, a: number, kneeL: number, kneeR: number, k: number) {
  void a;
  const bend = (thigh?: THREE.Bone, shin?: THREE.Bone, foot?: THREE.Bone, d = 0) => {
    if (!thigh || !shin || !foot || d < 0.01) return;
    thigh.quaternion.multiply(qa(1, 0, 0, -d * 0.5 * DEG * k, _t)); shin.quaternion.multiply(qa(1, 0, 0, d * DEG * k, _t)); foot.quaternion.multiply(qa(1, 0, 0, -d * 0.5 * DEG * k, _t));
  };
  bend(B.thighL, B.shinL, B.footL, kneeL); bend(B.thighR, B.shinR, B.footR, kneeR);
}
