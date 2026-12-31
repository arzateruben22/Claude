// Three drivers, each in a male or female presentation (cosmetic only: hands, sleeves, what's on the wrist).
// (2026-11-11) The driver's APPEARANCE comes from the chosen character (src/onfoot/cast.ts, Settings.character) when
// the player has picked one: characterLook below. The archetype (DRIVERS) is a look and a signature colour, nothing more.
// (owner, 2026-12-06: "drop the character skills and add just add mini-items to pick up while driving on the pursuit
// game mode to use the abilities instead"; owner-refs/briefs/pursuit-pickups-2026-12-06.md) No driver and no character
// carries an ability any more. The three abilities come only from Pursuit's pickups on the road (src/game/pickups.ts):
// one item held at a time, used once, no cooldown. They change the world, not the scoring rules: Pursuit still counts
// every pass and every crash the same way. Earned on the road only; nothing about them is sold.

import { castById, CastEntry } from '../onfoot/cast';

export type AbilityId = 'clear' | 'focus' | 'grip';
export type DriverId = 'closer' | 'ace' | 'wrench';
export type Presentation = 'm' | 'f';

// (owner's Sunday list, 2026-12-17: "Make the skill game drops that happen when playing pursuit are more amplified so the
// users can feel the effects") `power` is each effect's strength, a modest step up from the first version (Clear Path
// 35 % → 45 % fewer cars, Focus Time 0.70× → 0.65×, Locked In grip ×1.30 → ×1.35); the times are unchanged. `color`
// is the item's colour for the flash on use (the HUD's) and its sting (AudioEngine.abilitySting). Pursuit's floor is
// off while an effect runs (Game.floorOff). Nothing here is sold and no car's power changes: these come off the road.
export interface AbilityDef { id: AbilityId; name: string; blurb: string; duration: number; power: number; color: string }
export const ABILITIES: Record<AbilityId, AbilityDef> = {
  // cars ahead are thrown out of your lane and the ones beside it (traffic/toss.ts; on Anaheim's streets they change lanes); `power` of them thinned: fewer join beyond the haze.
  // Nothing in view disappears.
  clear: { id: 'clear', name: 'Clear Path', blurb: 'A wave throws the cars ahead of you aside for 6 s, and 45% fewer join. Nothing vanishes in view.', duration: 6, power: 0.45, color: '#5fe3ff' },
  // the world (traffic, its lights and sounds) runs at `power` of its speed; you and your car don't
  focus: { id: 'focus', name: 'Focus Time', blurb: 'The world slows to 65% for 5 s. Your car doesn\'t.', duration: 5, power: 0.65, color: '#c9a6ff' },
  // tyres bite: grip × `power`, the rain takes nothing off it, and the wheel's side of it is Physics' LOCK
  grip: { id: 'grip', name: 'Locked In', blurb: '35% more grip for 5 s, rain or shine: a sharper wheel, no slide, a knock moves you less.', duration: 5, power: 1.35, color: '#7dffa8' },
};
export const ABILITY_IDS = Object.keys(ABILITIES) as AbilityId[];

export interface DriverLook {
  skin: number; sleeve: number | null; gloves: number | null;
  watch: 'gold' | 'steel' | 'smart' | null; ring: boolean; bracelet: boolean; scale: number;
  pose: 'watch' | 'wave' | 'knee';                  // the archetype's pose (unused since 2026-12-06: the hands take the pose of the item used, Game.tryAbility)
  outfit?: 'shirt' | 'suit' | 'work'                // the sleeves: a pressed shirt's cuffs, a fire suit, a work shirt rolled up
    | 'jacket' | 'fur'                              // (pack, 2026-11-12) a suit jacket's sleeve over a sliver of shirt cuff; a fur shrug's sleeve from mid forearm (hands-acc.ts)
    | 'workcuff' | 'blazer' | 'short' | 'bomber';   // (the six, 2026-11-12) a canvas work cuff, a blazer cuff, a short sleeve above the elbow, a bomber's knit cuff (hands-acc.ts)
  cuff?: number;                                    // (pack) the shirt cuff's colour under a 'jacket' sleeve
  hairTie?: number | null;                          // (the six) an elastic hair tie on the right wrist, its colour (hands-acc.ts)
  accent?: number;                                  // the driver's signature colour (the UI's --drv), for the trim
  nails?: number | null;                            // the female presentation's polish (null: natural); unset: the caller's choice
}
// (2026-12-06) a look and a colour only: no `ability` (the abilities are Pursuit's pickups), and no blurb promises one
export interface DriverDef { id: DriverId; name: string; title: string; blurb: string }

export const DRIVERS: DriverDef[] = [
  { id: 'closer', name: 'The Closer', title: 'Dealmaker', blurb: 'Pressed shirt, heavy gold watch, never late. Signs in gold.' },
  { id: 'ace', name: 'The Ace', title: 'Racer', blurb: 'Gloves on, eyes up, a black fire suit. Signs in violet.' },
  { id: 'wrench', name: 'The Wrench', title: 'Engineer', blurb: 'Sleeves rolled, a smart watch on the wrist. Signs in green.' },
];

export const SKINS = [0xf1c6a5, 0xd9a37f, 0xb67a52, 0x8a5536, 0x5c3a24];

export function lookFor(id: DriverId, pres: Presentation, skinIdx: number): DriverLook {
  const skin = SKINS[Math.max(0, Math.min(SKINS.length - 1, skinIdx))];
  const scale = pres === 'f' ? 0.9 : 1;
  // the Closer: a pressed white (ivory for her) shirt with buttoned cuffs, the gold watch, a red polish; the Ace: a
  // black ribbed fire suit over knit cuffs and the R chevron patch, black racing gloves; the Wrench: an olive work shirt rolled
  // up past the forearm (a faint tan line), the smart watch with its green grip readout
  if (id === 'closer') return { skin, sleeve: pres === 'f' ? 0xe9e4da : 0xf2f2f0, gloves: null, watch: 'gold', ring: true, bracelet: pres === 'f', scale, pose: 'watch', outfit: 'shirt', accent: 0xffd166, nails: pres === 'f' ? 0xb4111c : null };
  if (id === 'ace') return { skin, sleeve: 0x1b1b1d, gloves: 0x121214, watch: null, ring: false, bracelet: false, scale, pose: 'wave', outfit: 'suit', accent: 0xb9a6ff, nails: null };
  return { skin, sleeve: null, gloves: null, watch: 'smart', ring: pres === 'f', bracelet: false, scale, pose: 'knee', outfit: 'work', accent: 0x7dffa8, nails: null };
}

// A bought driver style (src/store/cosmetics.json, type 'style': Night Shift, Golden Hour, Canyon Run), as the parts
// it overrides. The rule (2026-11-11): a style, when one is equipped, applies ON TOP of the character's own arms: its
// gloves, its watch and its sleeve (colour and end: 'knit' a ribbed cuff, 'cuff' a buttoned cuff) replace the
// character's, and its nail colour applies to a female presentation only; the skin tone and the hand shape stay the
// character's. (No equip slot for styles exists yet: their status is 'hook'. This is the function it will call.)
export interface DriverStyle { gloves: number | null; watch: 'gold' | 'steel' | 'smart' | null; sleeve: number; end: 'knit' | 'cuff'; nails: number | null }
export function withStyle(look: DriverLook, style: DriverStyle | null, pres: Presentation): DriverLook {
  if (!style) return look;
  return { ...look, gloves: style.gloves, watch: style.watch, sleeve: style.sleeve, outfit: style.end === 'knit' ? 'suit' : 'shirt', nails: pres === 'f' ? style.nails : look.nails };
}

/**
 * The driver's look with a character chosen: the character's skin tone, sleeves (colour and the closest sleeve the
 * hands have), watch, wrist and nails (cast.ts CastEntry.arms), on the archetype's pose (the ability's animation) and
 * its signature colour. No gloves: the six drive bare-handed. Without a character (an old save, or a new player who
 * hasn't picked one), it is lookFor's archetype look, exactly as before.
 */
export function characterLook(id: DriverId, character: string, pres: Presentation, skinIdx: number, style: DriverStyle | null = null): { look: DriverLook; presentation: Presentation; cast: CastEntry | null } {
  const c = castById(character);
  const base = lookFor(id, pres, skinIdx);
  if (!c) return { look: withStyle(base, style, pres), presentation: pres, cast: null };
  const a = c.arms, p = c.presentation;
  const look: DriverLook = {
    skin: c.look.skin, sleeve: a.sleeve, gloves: null, watch: a.watch, ring: a.ring, bracelet: a.bracelet, scale: p === 'f' ? 0.9 : 1,
    pose: base.pose, outfit: a.outfit, accent: base.accent, nails: a.nails,
    ...(a.cuff !== undefined ? { cuff: a.cuff } : {}),
    ...(a.hairTie !== undefined && a.hairTie !== null ? { hairTie: a.hairTie } : {}),
  };
  return { look: withStyle(look, style, p), presentation: p, cast: c };
}

// The abilities running now, each on its own clock (an item's effect: ABILITIES[id].duration from its use). An item of
// another kind used while one runs adds its effect; one of the same kind starts that effect's time again. No cooldown:
// the item is spent.
export class Effects {
  left: Record<AbilityId, number> = { clear: 0, focus: 0, grip: 0 };
  last: AbilityId | null = null;                    // the latest one started (the HUD's ring while no item is held)
  on(id?: AbilityId) { return id ? this.left[id] > 0 : this.left.clear > 0 || this.left.focus > 0 || this.left.grip > 0; }
  frac(id: AbilityId) { return this.left[id] / ABILITIES[id].duration; }   // 0..1 of its time left
  start(id: AbilityId) { this.left[id] = ABILITIES[id].duration; this.last = id; }
  // the ids whose time ran out on this step, into `out` (no array made per step)
  update(dt: number, out: AbilityId[]) {
    out.length = 0;
    for (const id of ABILITY_IDS) if (this.left[id] > 0) { this.left[id] -= dt; if (this.left[id] <= 0) { this.left[id] = 0; out.push(id); } }
    return out;
  }
  reset() { this.left.clear = 0; this.left.focus = 0; this.left.grip = 0; this.last = null; }
}
